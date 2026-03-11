from fastapi import HTTPException, status
import os
import uuid
from backend.services.audio_preprocess_service import *
from backend.services.mfa_service import *
from backend.db_connection.db import *
import json
from backend.services.gop_service import *
from backend.services.final_scoring_service import * 
#Implemented by Ariq Chowdhury

#Service class for preprocessing, aligning and gop service for user audio
class UserAudioService:
    def __init__(self, audio, language, passage_text, session_id, reference_passage_id):
        self.__audio = audio
        self.__session_id = session_id
        self.__reference_passage_id = reference_passage_id
        self.ALLOWED_EXTENSIONS = {"wav", "mp3", "m4a", "aac"}
        self.MAX_BYTES = 10 * 1024 * 1024 
        self.language = language
        self.passage_text = passage_text
    
    #Calls private functions
    def preprocessAndAlign(self):
        return self.__preprocess()
    
    #GOP (Scoring)
    def __gop(self, alignment_json, processed_abs_path, attempt_id, attempt_alignment_id):
        gop = GOPService(language_code=self.language)
        gop_result = gop.extract_gop_features(
            audio_wav_path=processed_abs_path,
            alignment_json=alignment_json,
        )
        conn = get_conn()
        try: 
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO attempt_gop
                    (attempt_id, attempt_alignment_id, gop_scores_jsonb, feature_matrix_jsonb, kaldi_model_used)
                    VALUES (%s, %s, %s::jsonb, %s::jsonb, %s)
                    ON CONFLICT (attempt_id)
                    DO UPDATE SET
                        attempt_alignment_id = EXCLUDED.attempt_alignment_id,
                        gop_scores_jsonb = EXCLUDED.gop_scores_jsonb,
                        feature_matrix_jsonb = EXCLUDED.feature_matrix_jsonb,
                        kaldi_model_used = EXCLUDED.kaldi_model_used,
                        created_at = CURRENT_TIMESTAMP;
                    """,
                    (
                        attempt_id,
                        attempt_alignment_id,
                        json_dumps(gop_result["gop_scores"]),
                        json_dumps(gop_result["feature_matrix"]),
                        gop_result["kaldi_model_used"],
                    )
                        )
                conn.commit()
                return attempt_id
        except Exception as e:
            print("ERROR IN GOP SERVICE: ", e)
        finally: 
            release_conn(conn)
    
    #Preprocessing (FFMPeg) and Aligning (MFA)
    async def __preprocess(self):
        ext = self.__audio.filename.split(".")[-1].lower()
        if ext not in self.ALLOWED_EXTENSIONS:
            raise HTTPException(status_code=400, detail="Invalid audio format (WAV, MP3, M4A, AAC)")
        
        content = await self.__audio.read()
        if len(content) > self.MAX_BYTES:
            raise HTTPException(status_code=400, detail="Audio file too large (max 10MB)")    
        
        tmp_dir = os.path.join("backend", "user_audio_upload", "tmp")
        os.makedirs(tmp_dir, exist_ok=True)

        tmp_name = f"{uuid.uuid4().hex}.{ext}"
        tmp_abs_path = os.path.join(tmp_dir, tmp_name)

        with open(tmp_abs_path, "wb") as f:
            f.write(content)

        uploads_dir = os.path.join("backend", "user_audio_upload")
        os.makedirs(uploads_dir, exist_ok=True)

        out_base = uuid.uuid4().hex 
        pre = AudioPreprocessService() 
        processed_abs_path, vad = pre.preprocess_reference_audio( 
            input_path=tmp_abs_path,
            output_dir=uploads_dir,
            output_basename=out_base,
        )
        processed_filename = os.path.basename(processed_abs_path)
        processed_audio_url = f"/user_audio_upload/{processed_filename}"
        print(" processed audio url: ", processed_audio_url)

        mfa = MFAService(language_code=self.language)
        try:
            alignment_json = mfa.run_alignment( 
                audio_wav_path=processed_abs_path,
                transcript_text=self.passage_text,
            )
        except Exception as e:
            print("MFA ERROR: ", e)
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Error running MFA")

        
        #for phoneme_sequence field in db based off of MFA output
        
        conn = get_conn()
        try: 
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO attempts
                    (session_id, reference_passage_id, user_audio_url, attempt_number)
                    VALUES (%s, %s, %s, (
                        SELECT COALESCE(MAX(attempt_number), 0) + 1
                        FROM attempts
                        WHERE session_id = %s
                    ))
                    RETURNING id;
                    """,
                    (self.__session_id, self.__reference_passage_id, processed_filename, self.__session_id),
                )
                conn.commit()
                attempt_id = cursor.fetchone()[0]
                print("ATTEMPT ID: ", attempt_id)
                
            phones_tier = next(
                (
                    t
                    for t in alignment_json.get("tiers", [])
                    if (t.get("name") or "").strip().lower() in ("phones", "phonemes")
                ),
                None,
            )

            phoneme_sequence = None
            if phones_tier:
                phoneme_sequence = " ".join(
                    (it.get("label") or "").strip()
                    for it in phones_tier.get("intervals", [])
                    if (it.get("label") or "").strip()
                    ) or None
                
                #fail if there are no phones
                if not phoneme_sequence:
                    raise HTTPException(status_code=400, detail="MFA output missing phones")

            with conn.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO attempt_alignment
                    (attempt_id, phoneme_sequence, alignment_timestamps, model_used)
                    VALUES (%s, %s, %s::jsonb, %s)
                    RETURNING id; 
                    """, 
                    (
                        attempt_id,
                        phoneme_sequence,
                        json_dumps(alignment_json),
                        f"MFA-{self.language}",
                    )
                )
                attempt_alignment_id = cursor.fetchone()[0]
                conn.commit()
                print("attempt alignment id: ", attempt_alignment_id)
                print(alignment_json)
                self.__gop(alignment_json, processed_abs_path, attempt_id, attempt_alignment_id)
                final_score = FinalScoringService(attempt_id).score_attempt()
                #final_result = FinalScoringService(attempt_id).score_attempt()
                return final_score
        except Exception as e:
            print("ERROR IN DB INSERTION IN USER AUDIO SERVICE: ", e)
            raise
        finally:
            release_conn(conn)
            os.remove(tmp_abs_path)
        
        
def json_dumps(obj) -> str:
    import json
    return json.dumps(obj, ensure_ascii=False)