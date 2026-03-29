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
        self.added_amt = 0
        self.skipped_amt = 0
        self.added_lst = []
        self.skipped_lst = []
        self.mispronunciation_amt = 0
        self.mispronunciation_lst = []
    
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
                self.__added_skipped()
                self.__mispronunciatio()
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
        print(self.user_audio_json)    

    
    
    #Angelo
    def __mispronunciation(self):
        pass
    
    #Parthiv
    def __timing_deviation(self):
        pass
    
        
                
            
        