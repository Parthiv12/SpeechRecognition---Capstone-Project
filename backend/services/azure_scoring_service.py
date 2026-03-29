from backend.db_connection.db import *

#Implemented by Ariq Chowdhury

class AzureScoringService:
    def __init__(self, reference_passage_id, reference_passage_text, user_audio_json):
        self.reference_passage_id = reference_passage_id
        self.reference_passage_text = reference_passage_text
        self.user_audio_json = user_audio_json
        self.reference_audio_json = None
        self.timing_deviation_amt = 0
        self.timing_deviation_lst = []
    
    def getScore(self):
        return self.__calculate_score()
    
    
    def __calculate_score(self):
        #Get ref audio json
        conn = get_conn()
        
        if isinstance(self.user_audio_json, list):
            self.user_audio_json = self.user_audio_json[0]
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
                self.__timing_deviation()
                
                if not self.reference_audio_json:
                    print("SELF REF AUDIO IS EMPTY WHEN GRABBED FROM DB")
                    raise
                # print("REF AUDIO JSON: ", self.reference_audio_json)
                # print("USER JSON: ", self.user_audio_json)
                
                
                
        except Exception as e:
            conn.rollback()
            print("ERROR WHILE SELECTING AZURE REF AUDIO JSON: ", e)
        finally:
            release_conn(conn)
            print("success")
            
    #Still need to finish timing deviation, will be completed Sunday morning. - Ariq
    def __timing_deviation(self):
        
        # print("TIMING DEVIATION: ", self.user_audio_json["NBest"][0]["Words"])
        # for nbest in self.user_audio_json.get("NBest", []):
        #     for word in nbest.get("Words", []):
        #         print("\n>>> WORD:", word.get("Word"))
        #         print("Offset:", word.get("Offset"))
        #         print("Duration:", word.get("Duration"))

        #         # #Word PronunciationAssessment
        #         # wpa = word.get("PronunciationAssessment", {})
        #         # print("  AccuracyScore:", wpa.get("AccuracyScore"))
        #         # print("  ErrorType:", wpa.get("ErrorType"))

        #         #Phonemes
        #         for phoneme in word.get("Phonemes", []):
        #             print("\n   PHONEME:", phoneme.get("Phoneme"))
        #             print("   Offset:", phoneme.get("Offset"))
        #             print("   Duration:", phoneme.get("Duration"))

        #             # #Phoneme PronunciationAssessment
        #             ppa = phoneme.get("PronunciationAssessment", {})
        #             # print("     AccuracyScore:", ppa.get("AccuracyScore"))

        #             #NBestPhonemes
        #             for alt in ppa.get("NBestPhonemes", []):
        #                 print("       Spoken Phoneme:", alt.get("Phoneme"), "Conf Score:", alt.get("Score"))
                        
        for word in self.reference_audio_json.get("words", []):
            print("\n>>> WORD:", word.get("Word"))
            print("Offset:", word.get("Offset"))
            print("Duration:", word.get("Duration"))

            for phoneme in word.get("Phonemes", []):
                print("\n   PHONEME:", phoneme.get("Phoneme"))
                print("   Offset:", phoneme.get("Offset"))
                print("   Duration:", phoneme.get("Duration"))

                # REF uses direct AccuracyScore (no nested PronunciationAssessment)
                print("     AccuracyScore:", phoneme.get("AccuracyScore"))

                # NBest phonemes
                for alt in phoneme.get("NBestPhonemes", []):
                    print(
                        "       Spoken Phoneme:",
                        alt.get("Phoneme"),
                        "Conf Score:",
                        alt.get("Score")
                    )
        
                
            
        