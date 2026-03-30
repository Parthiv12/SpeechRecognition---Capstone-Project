from backend.db_connection.db import *
import json
import jellyfish # pip install jellyfish

#Implemented by Ariq Chowdhury

MISPRONUNCIATION_THRESHOLD = 0.6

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
    
        
                
            
        