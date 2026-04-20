# This file handles Azure-based pronunciation scoring logic in the SpeechMatch backend.
#
# It provides helpers and services for:
# - Comparing user and reference phoneme sequences
# - Applying phoneme tolerance rules with Azure NBest phoneme data
# - Detecting mispronunciations, skipped words, added words, and timing issues
# - Producing detailed pronunciation scoring through AzureScoringService
#
# Ariq implemented the original AzureScoringService class and base added/skipped scoring logic.
# Sarah implemented _normalize_words(), _has_visible_phoneme_labels(), _build_corrected_added_slot_map(),
# _get_unplaced_added_after_reference_index(), _asr_replace_candidates(), and modified __added_skipped().
# Angelo implemented the phoneme comparison, NBest tolerance, mismatch severity, mispronunciation,
# reclassification, and timing deviation helpers.

from backend.db_connection.db import *
import json
from typing import Dict, Any, List, Optional
import difflib
import jellyfish # pip install jellyfish
import string
import inflect


_inflect = inflect.engine()

MISPRONUNCIATION_THRESHOLD = 0.6
PHONEME_LOW_ACCURACY_THRESHOLD = 65.0 # phoneme accuracy below this triggers mispronunciation
TIMING_TOO_SHORT_RATIO = 0.15 # user spoke word in < 15% of reference duration
TIMING_TOO_LONG_RATIO = 2.0 # user spoke word in > 3x reference duration

PHONEME_NBEST_TOLERANCE_SCORE = 50  # min score to accept a phoneme from NBest list
PHONEME_MISMATCH_RATIO_THRESHOLD = 0.4  # flag if > 40% of phonemes mismatch
PHONEME_MISMATCH_MIN_COUNT = 2  # require at least 2 mismatches regardless of ratio
SHORT_WORD_MAX_PHONEMES = 4  # catch 1-phoneme substitutions in short words
SINGLE_SUB_MIN_RATIO = 0.25  # catch meaningful substitutions without Azure confidence



# Added by Angelo
def _get_actual_phoneme(phoneme_entry, is_reference=False):
    if is_reference:
        nbest = phoneme_entry.get("NBestPhonemes", [])
    else:
        nbest = phoneme_entry.get("PronunciationAssessment", {}).get("NBestPhonemes", [])
    if nbest:
        return nbest[0].get("Phoneme", "")
    return phoneme_entry.get("Phoneme", "")

# Added by Angelo
def _get_nbest_set(phoneme_entry, is_reference=False, min_score=PHONEME_NBEST_TOLERANCE_SCORE):
    if is_reference:
        nbest = phoneme_entry.get("NBestPhonemes", [])
    else:
        nbest = phoneme_entry.get("PronunciationAssessment", {}).get("NBestPhonemes", [])
    return {
        e.get("Phoneme") for e in nbest
        if e.get("Score", 0) >= min_score and e.get("Phoneme")
    }

# Added by Angelo
def _phoneme_in_any_nbest(phoneme_str, phoneme_entries, is_reference, min_score=PHONEME_NBEST_TOLERANCE_SCORE):
    for entry in phoneme_entries:
        if phoneme_str in _get_nbest_set(entry, is_reference=is_reference, min_score=min_score):
            return True
    return False

# Added by Angelo
def _compare_phoneme_sequences(user_phonemes, ref_phonemes):
    user_actual = [_get_actual_phoneme(p, is_reference=False) for p in user_phonemes]
    ref_actual = [_get_actual_phoneme(p, is_reference=True) for p in ref_phonemes]
    matcher = difflib.SequenceMatcher(None, ref_actual, user_actual)
    mismatched = []

    for tag, i1, i2, j1, j2 in matcher.get_opcodes():
        if tag == "equal":
            continue

        if tag == "replace":
            for offset in range(max(i2 - i1, j2 - j1)):
                ri = i1 + offset if i1 + offset < i2 else None
                ui = j1 + offset if j1 + offset < j2 else None

                if ri is not None and ui is not None:
                    ref_nbest = _get_nbest_set(ref_phonemes[ri], is_reference=True)
                    user_nbest = _get_nbest_set(user_phonemes[ui], is_reference=False)
                    u_actual = user_actual[ui]
                    r_actual = ref_actual[ri]

                    if u_actual in ref_nbest or r_actual in user_nbest:
                        continue  # close enough

                    mismatched.append({
                        "ref_phoneme": r_actual,
                        "user_phoneme": u_actual,
                    })
                elif ri is not None:
                    r_actual_ph = ref_actual[ri]
                    nearby_user = user_phonemes[max(0, j1 - 1):j2 + 1]
                    if not _phoneme_in_any_nbest(r_actual_ph, nearby_user, is_reference=False):
                        mismatched.append({"ref_phoneme": r_actual_ph, "user_phoneme": None})
                else:
                    u_actual_ph = user_actual[ui]
                    nearby_ref = ref_phonemes[max(0, i1 - 1):i2 + 1]
                    if not _phoneme_in_any_nbest(u_actual_ph, nearby_ref, is_reference=True):
                        mismatched.append({"ref_phoneme": None, "user_phoneme": u_actual_ph})

        elif tag == "delete":
            nearby_user = user_phonemes[max(0, j1 - 1):j1 + 1]
            for ri in range(i1, i2):
                r_ph = ref_actual[ri]
                if not _phoneme_in_any_nbest(r_ph, nearby_user, is_reference=False):
                    mismatched.append({"ref_phoneme": r_ph, "user_phoneme": None})

        elif tag == "insert":
            nearby_ref = ref_phonemes[max(0, i1 - 1):i1 + 1]
            for ui in range(j1, j2):
                u_ph = user_actual[ui]
                if not _phoneme_in_any_nbest(u_ph, nearby_ref, is_reference=True):
                    mismatched.append({"ref_phoneme": None, "user_phoneme": u_ph})

    return mismatched

# Added by Angelo
def _is_severe_phoneme_mismatch(mismatched, user_phonemes, ref_phonemes):
    total_phonemes = max(len(user_phonemes), len(ref_phonemes))
    mismatch_ratio = len(mismatched) / total_phonemes if total_phonemes else 0
    substitution_count = sum(
        1 for item in mismatched
        if item.get("ref_phoneme") is not None and item.get("user_phoneme") is not None
    )

    if (len(mismatched) >= PHONEME_MISMATCH_MIN_COUNT and mismatch_ratio >= PHONEME_MISMATCH_RATIO_THRESHOLD):
        return True
    if substitution_count >= PHONEME_MISMATCH_MIN_COUNT:
        return True
    if (substitution_count >= 1 and total_phonemes <= SHORT_WORD_MAX_PHONEMES and mismatch_ratio >= SINGLE_SUB_MIN_RATIO):
        return True
    return False

# Added by Sarah
def _normalize_words(words):
    return [
        str(w).strip(string.punctuation).lower()
        for w in (words or [])
        if str(w).strip(string.punctuation)
    ]

# Added by Sarah
def _has_visible_phoneme_labels(phoneme_entries, is_reference=False):
    if not phoneme_entries:
        return False

    for entry in phoneme_entries:
        label = _get_actual_phoneme(entry, is_reference=is_reference)
        if str(label or "").strip():
            return True
    return False

class AzureScoringService:
    def __init__(self, attempt_id, reference_passage_id, reference_passage_text, user_audio_json, actual_text, asr_pass):
        self.attempt_id = attempt_id #added for db -sarah
        self.reference_passage_id = reference_passage_id
        self.reference_passage_text = reference_passage_text
        self.user_audio_json = user_audio_json
        self.reference_audio_json = None
        self.timing_deviation_amt = 0
        self.timing_deviation_lst = []
        self.added_amt = 0
        self.skipped_amt = 0
        self.added_lst = []
        self.added_slots = []  
        self.corrected_added_slots = {}
        self.unplaced_added_words = []
        self.skipped_lst = []
        self.mispronunciation_amt = 0
        self.mispronunciation_lst = []
        self.actual_text = actual_text
        self.asr_pass = asr_pass
    
    def getScore(self):
        return self.__calculate_score()

    def __normalize_word_text(self, text):
        return str(text or "").strip(string.punctuation).lower()

    def __build_word_results(self):
        reference_tokens = [
            str(word).strip(string.punctuation)
            for word in self.reference_passage_text.split()
            if str(word).strip(string.punctuation)
        ]

        word_results = [
            {
                "word_index": idx,
                "word_text": word,
                "status": "correct",
            }
            for idx, word in enumerate(reference_tokens)
        ]

        timing_queue = [
            self.__normalize_word_text(item.get("word"))
            for item in self.timing_deviation_lst
            if isinstance(item, dict) and self.__normalize_word_text(item.get("word"))
        ]
        mispronounced_queue = [
            self.__normalize_word_text(item.get("expected"))
            for item in self.mispronunciation_lst
            if isinstance(item, dict) and self.__normalize_word_text(item.get("expected"))
        ]
        skipped_queue = [
            self.__normalize_word_text(word)
            for word in self.skipped_lst
            if self.__normalize_word_text(word)
        ]

        ref_index = 0
        for item in self.user_audio_json:
            error_type = item.get("error_type")

            if error_type == "Insertion":
                continue
            if ref_index >= len(word_results):
                break

            current_norm = self.__normalize_word_text(word_results[ref_index]["word_text"])
            item_norm = self.__normalize_word_text(item.get("word"))
            
            
            if item_norm != current_norm and error_type not in ("Omission",):
                continue
            status = "correct"

            if error_type == "Omission" and not item.get("phonemes"):
                status = "skipped"
                if skipped_queue and skipped_queue[0] == current_norm:
                    skipped_queue.pop(0)
            elif mispronounced_queue and mispronounced_queue[0] == current_norm:
                status = "mispronounced"
                mispronounced_queue.pop(0)
            elif timing_queue and timing_queue[0] == current_norm:
                status = "timing"
                timing_queue.pop(0)

            word_results[ref_index]["status"] = status
            ref_index += 1

        total_words = len(word_results)
        correct_words = sum(1 for item in word_results if item["status"] == "correct")
        overall_accuracy = (correct_words / total_words * 100) if total_words else 0.0

        display_words = []
        ref_index = 0
        insertion_slot_idx = 0
        extra_added_by_ref_index = self._get_unplaced_added_after_reference_index()
        for item in self.user_audio_json:
            error_type = item.get("error_type")
            raw_word = item.get("word")

            if error_type == "Insertion":
                if insertion_slot_idx in self.corrected_added_slots:
                    display_words.append({
                        "word_text": self.corrected_added_slots[insertion_slot_idx],
                        "status": "added"
                    })
                insertion_slot_idx += 1
                continue

            if ref_index < len(word_results):
                current_norm = self.__normalize_word_text(word_results[ref_index]['word_text'])
                item_norm = self.__normalize_word_text(raw_word)
                
                if item_norm != current_norm and error_type not in ("Omission",):
                    continue
                display_words.append({
                    "word_text": word_results[ref_index]["word_text"],
                    "status": word_results[ref_index]["status"],
                })
                ref_index += 1
            
            
                if ref_index in extra_added_by_ref_index:     
                    for added_word in extra_added_by_ref_index[ref_index]:
                        display_words.append({
                            "word_text": added_word,
                            "status": "added"
                        })

        while ref_index < len(word_results):
            display_words.append({
                "word_text": word_results[ref_index]["word_text"],
                "status": word_results[ref_index]["status"],
            })

            ref_index += 1

            if ref_index in extra_added_by_ref_index:
                for added_word in extra_added_by_ref_index[ref_index]:
                    display_words.append({
                        "word_text": added_word,
                        "status": "added"
                    })

        return {
            "words": word_results,
            "display_words": display_words,
            "correct_words": correct_words,
            "total_words": total_words,
            "overall_accuracy": round(overall_accuracy, 1),
        }
    
    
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
                row = cursor.fetchone()
                self.reference_azure_id = row[0]  #for db
                self.reference_audio_json = row[3]
                #self.reference_audio_json = cursor.fetchone()[3]

                if isinstance(self.reference_audio_json, str):
                    self.reference_audio_json = json.loads(self.reference_audio_json)
                    
                self.reference_asr_words = _normalize_words(
                    self.reference_audio_json.get("asr_words", [])
                )

                self.__added_skipped()
                self.__mispronunciation()
                self.__reclassify_mispronunciations()
                self.__timing_deviation()
                word_summary = self.__build_word_results()
                
                if not self.reference_audio_json:
                    print("SELF REF AUDIO IS EMPTY WHEN GRABBED FROM DB")
                    raise
                # print("REF AUDIO JSON: ", self.reference_audio_json)
                # print("USER JSON: ", self.user_audio_json)
                word_and_duration = []
                i = 0
                for words in self.reference_audio_json['words']:
                    word_and_duration.append({
                        "word": words['Word'],
                        "index": i,
                        "duration": words['Duration'],
                        "offset": words['Offset']
                    })
                    i += 1
                result = {
                    "mispronounced": self.mispronunciation_lst,
                    "mispronounced_amt": self.mispronunciation_amt,
                    "mispronounced_words": self.mispronunciation_amt,
                    "skipped": self.skipped_lst,
                    "skipped_amt": self.skipped_amt,
                    "skipped_words": self.skipped_amt,
                    "added": self.added_lst,
                    "added_amt": self.added_amt,
                    "added_words": self.added_amt,
                    "timing": self.timing_deviation_lst,
                    "timing_amt": self.timing_deviation_amt,
                    "timing_words": self.timing_deviation_amt,
                    "correct_words": word_summary["correct_words"],
                    "total_words": word_summary["total_words"],
                    "overall_accuracy": word_summary["overall_accuracy"],
                    "words": word_summary["words"],
                    "display_words": word_summary["display_words"],
                    "ref_audio_words": word_and_duration
                }
                #sarah: lines from summary_for_db to return result
                #summary object for db insert
                summary_for_db = {
                    "attempt_id": self.attempt_id,
                    "reference_passage_id": self.reference_passage_id,
                    "reference_azure_id": self.reference_azure_id,
                    "overall_accuracy": result["overall_accuracy"],
                    "total_words": result["total_words"],
                    "correct_words": result["correct_words"],
                    "mispronounced_words": result["mispronounced_words"],
                    "timing_words": result["timing_words"],
                    "skipped_words": result["skipped_words"],
                    "added_words": result["added_words"],
                 }
                #insert summary row
                final_scoring_azure_id = self._insert_final_scoring_azure(conn, summary_for_db)

                # build word_status (from display_words)
                word_status_payload = [
                    {
                        "word": item["word_text"],
                        "status": item["status"]
                    }
                    for item in result["display_words"]
                ]
  
                spoken_phonemes_payload = self._build_spoken_phonemes_payload()

                self._insert_final_scoring_words_2(
                    conn,
                    final_scoring_azure_id,
                    word_status_payload,
                    spoken_phonemes_payload,
                )

                conn.commit()
                return result
          
        except Exception as e:
            conn.rollback()
            print("ERROR WHILE SELECTING AZURE REF AUDIO JSON: ", e)
        finally:
            release_conn(conn)
            print("success")

    #added by Sarah, to preserve the slot positions for the added words on the UI so the added words 
    #can be in the right place
    def _build_corrected_added_slot_map(self):
        self.corrected_added_slots = {}
        self.unplaced_added_words = []

        if not self.added_lst:
            return

        if not self.added_slots:
            self.unplaced_added_words = list(self.added_lst)
            return

        used_slot_indexes = set()
        search_start = 0

        
        asr_insertions_norm = [
            self.__normalize_word_text(w)
            for w in self._asr_insertions()
        ]      

        for corrected_word in self.added_lst:
            corrected_norm = self.__normalize_word_text(corrected_word)
            chosen_slot = None

            #if there is an exact or close match against a raw insertion slot
            for idx in range(search_start, len(self.added_slots)):
                if idx in used_slot_indexes:
                    continue

                raw_norm = self.__normalize_word_text(self.added_slots[idx]["raw_word"])

                if raw_norm == corrected_norm:
                    if corrected_norm in asr_insertions_norm:
                        chosen_slot = idx
                        break

                if raw_norm and corrected_norm:
                    sim = jellyfish.jaro_winkler_similarity(raw_norm, corrected_norm)
                    if sim >= 0.88 and corrected_norm in asr_insertions_norm:
                        chosen_slot = idx
                        break

            if chosen_slot is None:
                for idx in range(search_start, len(self.added_slots)):
                    if idx in used_slot_indexes:
                        continue

                    raw_norm = self.__normalize_word_text(self.added_slots[idx]["raw_word"])

                    if not raw_norm or not corrected_norm:
                        continue

                    sim = jellyfish.jaro_winkler_similarity(raw_norm, corrected_norm)
                    if sim >= 0.55:
                        chosen_slot = idx
                        break

            if chosen_slot is not None:
                self.corrected_added_slots[chosen_slot] = corrected_word
                used_slot_indexes.add(chosen_slot)
                search_start = chosen_slot + 1
            else:
                self.unplaced_added_words.append(corrected_word)

    #added by Sarah -uses ASR insertions as a fallback for extra added words
    #that the PA failed to create insertion slots for   
    def _get_unplaced_added_after_reference_index(self):
        placement_map = {}

        if not self.unplaced_added_words:
            return placement_map

        reference_tokens = [
            self.__normalize_word_text(word)
            for word in self.reference_passage_text.split()
            if self.__normalize_word_text(word)
        ]

        asr_tokens = [
            self.__normalize_word_text(word)
            for word in self.asr_pass
            if self.__normalize_word_text(word)
        ]

        matcher = difflib.SequenceMatcher(None, reference_tokens, asr_tokens)

        remaining = list(self.unplaced_added_words)

        for tag, i1, i2, j1, j2 in matcher.get_opcodes():
            if not remaining:
                break

            if tag in ("insert", "replace"):
                asr_chunk = asr_tokens[j1:j2]
                if not asr_chunk:
                    continue

                matched_here = []
                for token in asr_chunk:
                    if not remaining:
                        break

                    next_word = self.__normalize_word_text(remaining[0])
                    if token == next_word:
                        matched_here.append(remaining.pop(0))

                if matched_here:
                    placement_map.setdefault(i1, []).extend(matched_here)

        if remaining:
            placement_map.setdefault(len(reference_tokens), []).extend(remaining)

        return placement_map

    def _reconcile_with_asr(self, pa_added, asr_added):
        
        result = []
        pa_idx = 0
        asr_idx = 0

        while asr_idx < len(asr_added):
            asr_word = asr_added[asr_idx]
            
            
            matched = False
            for window in range(1, 4):
                pa_chunk = pa_added[pa_idx:pa_idx + window]
                combined = "".join(pa_chunk)
                
                sim = jellyfish.jaro_winkler_similarity(combined, asr_word)
                if sim >= 0.85 or combined == asr_word:
                    result.append(asr_word)
                    pa_idx += window
                    matched = True
                    break
            
            if not matched:
                result.append(asr_word)
                pa_idx += 1
            
            asr_idx += 1

        return result
    
    def _asr_insertions(self):
        
        def normalize(w):
            w = w.replace("\u2019", "'").replace("\u2018", "'").strip(string.punctuation).lower()
            if w.isdigit():
                return _inflect.number_to_words(w).replace("-", " ").replace(",", "")
            return w

        reference_tokens = [
            normalize(w)
            for w in self.reference_passage_text.split()
            if normalize(w)
        ]
        asr_normalized = [normalize(w) for w in self.asr_pass]

        matcher = difflib.SequenceMatcher(None, reference_tokens, asr_normalized)
        insertions = []
        for tag, i1, i2, j1, j2 in matcher.get_opcodes():
            #if tag in ("insert", "replace"): 
            if tag == "insert": #changed to just insert so a substitution doesnt count as an added an mispronounced word, but counts as one mispronounced word. -sarah
                insertions.extend(self.asr_pass[j1:j2])
        return insertions
    
    #Ariq and modified by Sarah to call the build_corrected_added_slot_map helper and other minor edits
    def __added_skipped(self):
        print("PASSED IN OUTPUT: ")

        insertion_slot_idx = 0
        raw_added_words = []

        for output in self.user_audio_json:
            print("Word: ", output["word"])
            print("Error: ", output['error_type'])
            # print("phonemes: ", output['phonemes'])
            # Insertions are extra spoken words, regardless of whether Azure
            # attached phoneme detail to that inserted token.
            
            if output['error_type'] == "Insertion":
                raw_word = output["word"]

                self.added_slots.append({
                    "slot_index": insertion_slot_idx,
                    "raw_word": raw_word,
                })
                raw_added_words.append(raw_word)

                self.added_amt += 1
                self.added_lst.append(raw_word)
                insertion_slot_idx += 1
                continue
            
            # Omission without phonemes means the word was truly not spoken.
            # Omission with phonemes is handled later as a possible substitution.
            if output['error_type'] == "Omission" and output['phonemes'] == None:
                self.skipped_amt += 1
                self.skipped_lst.append(output['word'])
            
        if self.asr_pass and raw_added_words:
            asr_insertions = self._asr_insertions()
            if asr_insertions:
                self.added_lst = self._reconcile_with_asr(raw_added_words, asr_insertions)
                self.added_amt = len(self.added_lst)
        
        self._build_corrected_added_slot_map()
        print("unplaced added words: ", self.unplaced_added_words)
        print("extra added fallback placement: ", self._get_unplaced_added_after_reference_index())
        print("raw insertion slots: ", self.added_slots)
        print("corrected insertion slot map: ", self.corrected_added_slots)
        print("added words amt: ", self.added_amt)
        print("added words: ", self.added_lst)
        print("skipped words amt: ", self.skipped_amt)
        print("skipped words: ", self.skipped_lst)

    #added by Sarah
    def _asr_replace_candidates(self):
        reference_tokens = self.reference_asr_words or [
            self.__normalize_word_text(w)
            for w in self.reference_passage_text.split()
            if self.__normalize_word_text(w)
        ]

        user_tokens = [
            self.__normalize_word_text(w)
            for w in self.asr_pass
            if self.__normalize_word_text(w)
        ]

        matcher = difflib.SequenceMatcher(None, reference_tokens, user_tokens)
        replacements = {}

        for tag, i1, i2, j1, j2 in matcher.get_opcodes():
            if tag != "replace":
                continue

            ref_chunk = reference_tokens[i1:i2]
            user_chunk = user_tokens[j1:j2]

            for offset in range(min(len(ref_chunk), len(user_chunk))):
                expected = ref_chunk[offset]
                said = user_chunk[offset]
                replacements.setdefault(expected, []).append(said)

        return replacements      
    
    # Angelo
    def __mispronunciation(self):
        reference_tokens = [
            str(word).strip(string.punctuation).lower()
            for word in self.reference_passage_text.split()
            if str(word).strip(string.punctuation)
        ]

        ref_words_data = (self.reference_audio_json or {}).get("words", [])
        ref_word_slots = []
        for rw in ref_words_data:
            ref_word_slots.append({
                "word": str(rw.get("Word") or "").strip().lower(),
                "phonemes": rw.get("Phonemes", []) or [],
            })

        asr_replace_map = self._asr_replace_candidates()
        used_replacement_counts = {}

        ref_index = 0
        
        #cooldown_remaining = 0 #added -sarah

        for i, output in enumerate(self.user_audio_json):
            error_type = output.get("error_type", "")
            if error_type == "Insertion":
                continue

            user_phonemes = output.get("phonemes") or []
            word_text = str(output.get("word") or "").strip().lower()
            expected_word = (
                reference_tokens[ref_index] if ref_index < len(reference_tokens) else word_text
            )
            ref_slot = ref_word_slots[ref_index] if ref_index < len(ref_word_slots) else {}
            ref_phonemes = ref_slot.get("phonemes", []) or []
            
            #if word_text != expected_word:
            #    ref_index += 1
            #    continue

            # Nothing spoken in this reference slot
            if error_type == "Omission" and not user_phonemes:
                ref_index += 1
                continue
            if not user_phonemes:
                ref_index += 1
                continue

            #fixed issue of added words not properly recognized by Azure messing up the alignment  
            #and marking everything else after as incorrect -sarah 
            #creates a "cooldown" state if the user word doesnt match the reference word
            #temporarily to prevent words to be mistakenly scored as mispronoucned
            #exit cooldown if the spoken word matches the reference word
            #if cooldown_remaining > 0:
            #    if word_text == expected_word:
            #        cooldown_remaining = 0
            #    else:
            #        cooldown_remaining -= 1
            #        continue
            #check if spoken and expected word are aligned
            #words_match_exact = bool(word_text and expected_word and word_text == expected_word)
            #close match is still aligned
            #words_match_close = (
            #    bool(word_text and expected_word)
            #    and jellyfish.jaro_winkler_similarity(word_text, expected_word) >= 0.88
            #)
            #if the user word is not exact or close, assume alignment has shifted because azure missed an added word
            #instead of marking the word as mispronounced, start a cooldown
            #if not words_match_exact and not words_match_close:
            #    cooldown_remaining = 2 #skip next 2 words to realign. consider changing it to 1
            #    continue    

            # Azure bleeds the next inserted word's phoneme into this word's last phoneme
            # Skip it
            next_word = self.user_audio_json[i + 1] if i + 1 < len(self.user_audio_json) else None
            if (next_word and next_word.get("error_type") == "Insertion"
                    and len(user_phonemes) >= 2):
                last_dur = user_phonemes[-1].get("Duration", 0)
                other_durs = [p.get("Duration", 0) for p in user_phonemes[:-1]]
                avg_other = sum(other_durs) / len(other_durs)
                if avg_other > 0 and last_dur / avg_other > 2.0:
                    print(f"Suppressed absorption artifact: {output['word']!r} "
                          f"(last phoneme {last_dur} vs avg others {avg_other:.0f})")
                    ref_index += 1
                    continue

            user_has_labels = _has_visible_phoneme_labels(user_phonemes, is_reference=False)
            ref_has_labels = _has_visible_phoneme_labels(ref_phonemes, is_reference=True)

            # keeping alignment protection when phoneme labels are present
            if user_has_labels and ref_has_labels:
                if word_text != expected_word:
                    ref_index += 1
                    continue

            if ref_phonemes and user_has_labels and ref_has_labels:
                mismatched = _compare_phoneme_sequences(user_phonemes, ref_phonemes)
                if _is_severe_phoneme_mismatch(mismatched, user_phonemes, ref_phonemes):
                    self.mispronunciation_lst.append({
                        "expected": expected_word,
                        "said": word_text if word_text and word_text != expected_word else None,
                        "phonemes": user_phonemes,
                        "ref_phonemes": ref_phonemes,
                        "mismatched_phonemes": mismatched,
                        "source": "phoneme_comparison",
                    })
                    self.mispronunciation_amt += 1
            else:
                replaced_words = asr_replace_map.get(expected_word, [])
                used_idx = used_replacement_counts.get(expected_word, 0)
                replacement_word = replaced_words[used_idx] if used_idx < len(replaced_words) else None

                if replacement_word is not None:
                    used_replacement_counts[expected_word] = used_idx + 1

                if error_type == "Mispronunciation":
                    self.mispronunciation_lst.append({
                        "expected": output["word"],
                        "said": None,
                        "phonemes": user_phonemes,
                        "source": "azure_fallback",
                    })
                    self.mispronunciation_amt += 1
                    
            ref_index += 1

        print(f"Mispronounced ({self.mispronunciation_amt}): {self.mispronunciation_lst}")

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
    
    # Angelo
    def __timing_deviation(self):
        ref_words = (self.reference_audio_json or {}).get("words", [])
        ref_durations = {}
        for w in ref_words:
            word_text = str(w.get("Word") or "").strip().lower()
            duration = w.get("Duration")
            if word_text and duration and word_text not in ref_durations:
                ref_durations[word_text] = int(duration)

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

    #added by sarah
    #inserts the overall scoring summary for a user attempt into the final_score_azure table
    def _insert_final_scoring_azure(self, conn, summary: Dict[str, Any]) -> int:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO final_scoring_azure
                (
                    attempt_id,
                    reference_passage_id,
                    reference_azure_id,
                    overall_accuracy,
                    total_words,
                    correct_words,
                    mispronounced_words,
                    timing_words,
                    skipped_words,
                    added_words
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id;
                """,
                (
                    summary["attempt_id"],
                    summary["reference_passage_id"],
                    summary.get("reference_azure_id"),
                    summary["overall_accuracy"],
                    summary["total_words"],
                    summary["correct_words"],
                    summary["mispronounced_words"],
                    summary["timing_words"],
                    summary["skipped_words"],
                    summary["added_words"],
                ),
            )
            return cursor.fetchone()[0]
    
    #added by sarah
    #stores word level results for the final scoring
    #word status: [{word: "cat", status: "correct"})
    #spoken_phonemes: what phonemes were expected and what the user spoke instead (excluding added and skipped words)
    #can potentially be used later for analytics
    def _insert_final_scoring_words_2(
        self,
        conn,
        final_scoring_azure_id: int,
        word_status: List[Dict[str, Any]],
        spoken_phonemes: Optional[List[Dict[str, Any]]],
    ) -> int:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO final_scoring_words_2
                (
                    final_scoring_azure_id,
                    word_status,
                    spoken_phonemes
                )
                VALUES (%s, %s::jsonb, %s::jsonb)
                RETURNING id;
                """,
                (
                    final_scoring_azure_id,
                    json.dumps(word_status),
                    json.dumps(spoken_phonemes) if spoken_phonemes is not None else None,
                ),
            )
            return cursor.fetchone()[0]
    
    #sarah    
    #extracting simple word-level results for storage
    #important for session history and end session details word highlighting
    def _build_word_status_payload(self, display_words: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        return [
            {
                "word": item.get("word_text"),
                "status": item.get("status"),
            }
            for item in display_words
        ]
    
    #sarah
    #For generating expected phoneme (reference) vs spoken phoneme data (top Nbest result from Azure)
    #returns non if no valid phoneme data exists
    def _build_spoken_phonemes_payload(self) -> Optional[List[Dict[str, Any]]]:
        spoken_phonemes = []

        for item in self.user_audio_json:
            word = item.get("word")
            phonemes = item.get("phonemes")

            if not word or not phonemes:
                continue

            phoneme_list = []
            for phoneme in phonemes:
                expected = phoneme.get("Phoneme")

                nbest = phoneme.get("PronunciationAssessment", {}).get("NBestPhonemes", [])
                spoken = None

                if nbest:
                    spoken = nbest[0].get("Phoneme") #takes the highest confidence phoneme

                phoneme_list.append({
                    "phoneme": expected,
                    "spoken": spoken 
                })

            if phoneme_list:
                spoken_phonemes.append({
                    "word": word,
                    "phonemes": phoneme_list,
                })

        return spoken_phonemes if spoken_phonemes else None
