from backend.db_connection.db import *
import json
import jellyfish # pip install jellyfish

#Implemented by Ariq Chowdhury

MISPRONUNCIATION_THRESHOLD = 0.6
PHONEME_LOW_ACCURACY_THRESHOLD = 65.0 # phoneme accuracy below this triggers mispronunciation
TIMING_TOO_SHORT_RATIO = 0.15 # user spoke word in < 15% of reference duration
TIMING_TOO_LONG_RATIO = 3.0 # user spoke word in > 3x reference duration

class AzureScoringService:
    def __init__(self, reference_passage_id, reference_passage_text, user_audio_json, actual_text):
        self.reference_passage_id = reference_passage_id
        self.reference_passage_text = reference_passage_text
        self.user_audio_json = user_audio_json
        self.reference_audio_json = None
        self.timing_deviation_amt = 0
        self.timing_deviation_lst = []
        self.added_amt = 0
        self.skipped_amt = 0
        self.added_lst = []
        self.skipped_lst = []
        self.mispronunciation_amt = 0
        self.mispronunciation_lst = []
        self.actual_text = actual_text
    
    def getScore(self):
        return self.__calculate_score()
    
    
    def __calculate_score(self):
        #Get ref audio json
        conn = get_conn()
        
        try:
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    SELECT * FROM reference_azure WHERE
                    reference_passage_id = %s;
                    """,
                    (
                        self.reference_passage_id,
                    ),
                )
                self.reference_audio_json = cursor.fetchone()[3]
                if isinstance(self.reference_audio_json, str):
                    self.reference_audio_json = json.loads(self.reference_audio_json)
                self.__added_skipped()
                self.__mispronunciation()
                self.__reclassify_mispronunciations()
                self.__timing_deviation()
                
                if not self.reference_audio_json:
                    print("SELF REF AUDIO IS EMPTY WHEN GRABBED FROM DB")
                    raise
                # print("REF AUDIO JSON: ", self.reference_audio_json)
                # print("USER JSON: ", self.user_audio_json)
                return {
                    "mispronounced": self.mispronunciation_lst,
                    "mispronounced_amt": self.mispronunciation_amt,
                    "skipped": self.skipped_lst,
                    "skipped_amt": self.skipped_amt,
                    "added": self.added_lst,
                    "added_amt": self.added_amt,
                    "timing": self.timing_deviation_lst,
                    "timing_amt": self.timing_deviation_amt,
                }
                
                
        except Exception as e:
            conn.rollback()
            print("ERROR WHILE SELECTING AZURE REF AUDIO JSON: ", e)
        finally:
            release_conn(conn)
            print("success")
            
    #Ariq
    def __added_skipped(self):
        print("PASSED IN OUTPUT: ")
        for output in self.user_audio_json:
            print("Word: ", output["word"])
            print("Error: ", output['error_type'])
            print("phonemes: ", output['phonemes'])
            if output['error_type'] == "Insertion" and output['phonemes'] == None:
                self.added_amt += 1
                self.added_lst.append(output['word'])
            if output['error_type'] == "Omission" and output['phonemes'] == None:
                self.skipped_amt += 1
                self.skipped_lst.append(output['word'])
            
        print("added words amt: ", self.added_amt)
        print("added words: ", self.added_lst)
        print("skipped words amt: ", self.skipped_amt)
        print("skipped words: ", self.skipped_lst)

    
    # Angelo
    def __mispronunciation(self):
        ## Pass 1: words Azure explicitly tagged as mispronunciation
        for i, output in enumerate(self.user_audio_json):
            if output["error_type"] != "Mispronunciation":
                continue

            phonemes = output.get("phonemes") or []

            # AZURE BOUNDARY ABSORPTION ARTIFACT: when an Insertion immediately
            # follows this word, Azure absorbs the insertion's leading sound into
            # this word's last phoneme, extending its duration and tanking the score.
            # Next word is Insertion AND last phoneme duration > 2x the
            # average duration of the other phonemes
            next_word = self.user_audio_json[i + 1] if i + 1 < len(self.user_audio_json) else None
            if (next_word and next_word.get("error_type") == "Insertion"
                    and len(phonemes) >= 2):
                last_dur = phonemes[-1].get("Duration", 0)
                other_durs = [p.get("Duration", 0) for p in phonemes[:-1]]
                avg_other = sum(other_durs) / len(other_durs)
                if avg_other > 0 and last_dur / avg_other > 2.0:
                    print(f"Suppressed absorption artifact mispronunciation: {output['word']!r} "
                          f"(last phoneme {last_dur} vs avg others {avg_other:.0f})")
                    continue

            self.mispronunciation_lst.append({
                "expected": output["word"],
                "said": None, # Azure knows what was expected, not what was said
                "phonemes": phonemes,
                "source": "azure",
            })
            self.mispronunciation_amt += 1

        ## Pass 2: words Azure passed no error but with at least one badly scored phoneme
        already_flagged = {m["expected"].lower() for m in self.mispronunciation_lst}
        for output in self.user_audio_json:
            if output["error_type"] != "None":
                continue
            word = output["word"].lower()
            if word in already_flagged:
                continue
            phonemes = output.get("phonemes") or []
            low = [
                p for p in phonemes
                if p.get("PronunciationAssessment", {}).get("AccuracyScore", 100) < PHONEME_LOW_ACCURACY_THRESHOLD
            ]
            if low:
                self.mispronunciation_lst.append({
                    "expected": output["word"],
                    "said": None,
                    "phonemes": phonemes,
                    "source": "phoneme_score",
                })
                self.mispronunciation_amt += 1

        print(f"Mispronounced after Pass 1+2 ({self.mispronunciation_amt}): {self.mispronunciation_lst}")

    # Angelo
    def __reclassify_mispronunciations(self):
        reclassified_added = set()
        remaining_skipped  = []

        for skipped_word in self.skipped_lst:
            skipped_meta = jellyfish.metaphone(skipped_word)
            matched = False

            for added_word in self.added_lst:
                if added_word in reclassified_added:
                    continue

                added_meta = jellyfish.metaphone(added_word)
                phonetic_match = (skipped_meta == added_meta)
                jaro_score = jellyfish.jaro_winkler_similarity(
                    skipped_word.lower(), added_word.lower()
                )

                if phonetic_match or jaro_score >= MISPRONUNCIATION_THRESHOLD:
                    self.mispronunciation_lst.append({
                        "expected": skipped_word,
                        "said": added_word,
                        "phonetic_match": phonetic_match,
                        "jaro_winkler": round(jaro_score, 2),
                        "source": "reclassified",
                    })
                    self.mispronunciation_amt += 1
                    reclassified_added.add(added_word)
                    matched = True
                    break

            if not matched:
                remaining_skipped.append(skipped_word)

        self.skipped_lst = remaining_skipped
        self.skipped_amt = len(self.skipped_lst)

        # Omission+phonemes words — Azure had phoneme data but still marked
        # the word as Omission because the actual utterance diverged too far.
        # These words are NOT in skipped_lst but the user did say something in that
        # position, so try to match them against remaining added words.
        for user_word in self.user_audio_json:
            if user_word.get("error_type") != "Omission":
                continue
            phonemes = user_word.get("phonemes")
            if not phonemes:
                continue  # truly not spoken — already in skipped_lst

            expected_word = user_word["word"]
            expected_meta = jellyfish.metaphone(expected_word)

            # Average phoneme accuracy for this word. If it's high the user said
            # the word correctly then Azure's phoneme assessment is more reliable than
            # plain ASR here
            scores = [
                p.get("PronunciationAssessment", {}).get("AccuracyScore", 100)
                for p in phonemes
            ]
            avg_phoneme_accuracy = sum(scores) / len(scores) if scores else 100

            for added_word in self.added_lst:
                if added_word in reclassified_added:
                    continue

                added_meta = jellyfish.metaphone(added_word)
                phonetic_match = (expected_meta == added_meta)
                jaro_score = jellyfish.jaro_winkler_similarity(
                    expected_word.lower(), added_word.lower()
                )

                if phonetic_match or jaro_score >= MISPRONUNCIATION_THRESHOLD:
                    reclassified_added.add(added_word)
                    if avg_phoneme_accuracy < PHONEME_LOW_ACCURACY_THRESHOLD:
                        # Phonemes are ACTUALLY bad — genuine mispronunciation
                        self.mispronunciation_lst.append({
                            "expected": expected_word,
                            "said": added_word,
                            "phonetic_match": phonetic_match,
                            "jaro_winkler": round(jaro_score, 2),
                            "source": "reclassified",
                        })
                        self.mispronunciation_amt += 1
                    break

        self.added_lst = [w for w in self.added_lst if w not in reclassified_added]
        self.added_amt = len(self.added_lst)

        print(f"After reclassification:")
        print(f"Skipped ({self.skipped_amt}): {self.skipped_lst}")
        print(f"Added ({self.added_amt}): {self.added_lst}")
        print(f"Mispronounced ({self.mispronunciation_amt}): {self.mispronunciation_lst}")
    
    #Parthiv
    def __timing_deviation(self):
        ref_words = (self.reference_audio_json or {}).get("words", [])
        ref_durations = {}
        for w in ref_words:
            word_text = str(w.get("Word") or "").strip().lower()
            duration = w.get("Duration")
            if word_text and duration and word_text not in ref_durations:
                ref_durations[word_text] = int(duration)

        # Words already classified as added or skipped have no timing comparison to make
        excluded = set(w.strip().lower() for w in self.added_lst + self.skipped_lst)

        for i, user_word in enumerate(self.user_audio_json):
            error_type = (user_word.get("error_type") or "").strip()
            # Insertions have no reference counterpart so skip them
            # Omissions with phonemes were actually spoken
            # Omissions without phonemes were truly not spoken so skip them
            if error_type == "Insertion":
                continue
            if error_type == "Omission" and not user_word.get("phonemes"):
                continue

            # Skip words immediately followed by an Insertion whose last phoneme is
            # disproportionately long — same boundary absorption artifact suppressed
            # in __mispronunciation: Azure absorbs the insertion's leading sound into
            # this word's last phoneme, inflating its duration and the timing ratio.
            next_word = self.user_audio_json[i + 1] if i + 1 < len(self.user_audio_json) else None
            if next_word and next_word.get("error_type") == "Insertion":
                phonemes = user_word.get("phonemes") or []
                if len(phonemes) >= 2:
                    last_dur = phonemes[-1].get("Duration", 0)
                    other_durs = [p.get("Duration", 0) for p in phonemes[:-1]]
                    avg_other = sum(other_durs) / len(other_durs)
                    if avg_other > 0 and last_dur / avg_other > 2.0:
                        continue

            word_text = str(user_word.get("word") or "").strip().lower()
            user_duration = user_word.get("duration")

            if not word_text or not user_duration or word_text in excluded:
                continue

            ref_duration = ref_durations.get(word_text)
            if not ref_duration:
                continue

            ratio = int(user_duration) / int(ref_duration)

            if ratio < TIMING_TOO_SHORT_RATIO:
                self.timing_deviation_lst.append({"word": word_text, "detail": "too_short", "ratio": round(ratio, 3)})
                self.timing_deviation_amt += 1
            elif ratio > TIMING_TOO_LONG_RATIO:
                self.timing_deviation_lst.append({"word": word_text, "detail": "too_long", "ratio": round(ratio, 3)})
                self.timing_deviation_amt += 1

        print(f"Timing deviation ({self.timing_deviation_amt}): {self.timing_deviation_lst}")