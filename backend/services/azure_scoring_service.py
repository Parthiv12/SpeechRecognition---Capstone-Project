from backend.db_connection.db import *
import json

#Implemented by Ariq Chowdhury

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
                #self.__mispronunciatio()
                #self.__timing_deviation()
                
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

    
    
    #Angelo
    def __mispronunciation(self):
        pass
    
    #Parthiv
    def __timing_deviation(self):
        pass
    
        
                
            
        