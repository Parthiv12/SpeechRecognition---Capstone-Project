from backend.db_connection.db import *
import json
import jellyfish # pip install jellyfish

#Implemented by Ariq Chowdhury

MISPRONUNCIATION_THRESHOLD = 0.6

class AzureScoringService:

    # --- Timing/Deviation Helpers ---
    def calculate_deviation(reference_text: str, spoken_text: str) -> dict:
        """
        Aligns reference and spoken text at the word level and computes deviation metrics.
        Uses a simple edit distance (Levenshtein) alignment.
        """
        import re
        def tokenize(text):
            # Lowercase, remove punctuation, split on whitespace
            return re.findall(r'\b\w+\b', text.lower())

        ref_words = tokenize(reference_text)
        spoken_words = tokenize(spoken_text)
        n, m = len(ref_words), len(spoken_words)

        # DP table for edit distance
        dp = [[0] * (m + 1) for _ in range(n + 1)]
        for i in range(n + 1):
            dp[i][0] = i
        for j in range(m + 1):
            dp[0][j] = j

        for i in range(1, n + 1):
            for j in range(1, m + 1):
                if ref_words[i - 1] == spoken_words[j - 1]:
                    dp[i][j] = dp[i - 1][j - 1]
                else:
                    dp[i][j] = 1 + min(
                        dp[i - 1][j],    # deletion
                        dp[i][j - 1],    # insertion
                        dp[i - 1][j - 1] # substitution
                    )

        # Backtrack to get alignment
        i, j = n, m
        matched, missing, extra, substituted = 0, [], [], []
        while i > 0 or j > 0:
            if i > 0 and j > 0 and ref_words[i - 1] == spoken_words[j - 1]:
                matched += 1
                i -= 1
                j -= 1
            elif i > 0 and j > 0 and dp[i][j] == 1 + dp[i - 1][j - 1]:
                substituted.append((ref_words[i - 1], spoken_words[j - 1]))
                i -= 1
                j -= 1
            elif j > 0 and dp[i][j] == 1 + dp[i][j - 1]:
                extra.append(spoken_words[j - 1])
                j -= 1
            else:
                missing.append(ref_words[i - 1])
                i -= 1

        missing_count = len(missing)
        extra_count = len(extra)
        substitution_count = len(substituted)
        deviation_score = max(
            0.0,
            100.0 * (
                1.0 - (
                    missing_count + extra_count + substitution_count
                ) / max(1, len(ref_words))
            )
        )

        return {
            "reference_word_count": len(ref_words),
            "spoken_word_count": len(spoken_words),
            "matched_words": matched,
            "missing_words": missing[::-1],
            "extra_words": extra[::-1],
            "substituted_words": substituted[::-1],
            "deviation_score": deviation_score
        }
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
            if output['error_type'] == "Omission" and output['phonemes'] == None or output['word'] not in self.actual_text :
                self.skipped_amt += 1
                self.skipped_lst.append(output['word'])
            
        print("added words amt: ", self.added_amt)
        print("added words: ", self.added_lst)
        print("skipped words amt: ", self.skipped_amt)
        print("skipped words: ", self.skipped_lst)

    
    # Angelo
    def __mispronunciation(self):
        ## Catch words Azure explicitly tagged as mispronunciation
        ## These have phoneme data meaning Azure heard SOMETHING but scored it poorly
        for output in self.user_audio_json:
            if output["error_type"] == "Mispronunciation":
                self.mispronunciation_lst.append({
                    "expected": output["word"],
                    "said": None, # Azure knows what was expected, not what was said
                    "phonemes": output["phonemes"],
                    "source": "azure",
                })
                self.mispronunciation_amt += 1

        print(f"Mispronounced after Pass 1 ({self.mispronunciation_amt}): {self.mispronunciation_lst}")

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
        self.added_lst = [w for w in self.added_lst if w not in reclassified_added]
        self.added_amt = len(self.added_lst)

        print(f"After reclassification:")
        print(f"Skipped ({self.skipped_amt}): {self.skipped_lst}")
        print(f"Added ({self.added_amt}): {self.added_lst}")
        print(f"Mispronounced ({self.mispronunciation_amt}): {self.mispronunciation_lst}")
    
    #Parthiv
    def __timing_deviation(self):
        pass
    
        
                
            
        