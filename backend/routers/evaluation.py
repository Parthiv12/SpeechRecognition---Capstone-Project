import time
import traceback

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, BackgroundTasks, WebSocket, WebSocketDisconnect

from backend.security import get_current_user
from backend.db_connection.db import get_conn, release_conn
from backend.security import get_current_user
import asyncio
from fastapi.concurrency import run_in_threadpool
from backend.services.azure_service import *
from backend.services.audio_preprocess_service import *

#Implemented by Ariq Chowdhury
# Sarah added the original evaluate route and service structure.
# Added by Angelo: import cleanup, timing/debug prints, exception handling,
# and final_score response handling.

#Preprocesses user audio with FFMpeg
#Uses Microsoft Azure's Speech Pronunciation Assessment Tool for evaluation
#Further refining of evaluation and scoring using custom algorithms and jellyfish library.
router = APIRouter()

@router.post("/new_evaluation")
async def audio_stream(
    audio_file: UploadFile = File(...), 
    _: str = Depends(get_current_user),
    language_code: str = Form(...),
    passage_text: str = Form(""),
    reference_passage_id: str = Form(...),
    session_id: str = Form(...),
    ):
    file_bytes = await audio_file.read()
    filename = audio_file.filename
    conn = get_conn()
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO evaluation_jobs (status, progress)
                VALUES ('processing', 0)
                RETURNING id
                """
            )
            job_id = cursor.fetchone()[0]
        conn.commit()
        service = AzureService(filebytes=file_bytes, filename=filename, reference_passage_text=passage_text, lang=language_code, session_id=session_id, reference_passage_id=reference_passage_id, job_id=job_id)
        try:
            async def run_job():
                try:
                    await run_in_threadpool(
                        lambda: asyncio.run(service.assess())
                    )
                except Exception as e:
                    print("error: ", e)
                    raise HTTPException(status_code=400, detail="error")
            try:
                asyncio.create_task(run_job())
                return {"job_id": job_id}
            except Exception as e:
                return
        except Exception as e:
            print("Preprocess Error: ", e)
            raise HTTPException(status_code=500, detail="error")

    except HTTPException as http_error:
        print("HTTPException in /new_evaluation:", http_error.detail)
        raise http_error

    except Exception as e:
        print("UNHANDLED /new_evaluation ERROR:", repr(e))
        traceback.print_exc()
        raise HTTPException(status_code=500, detail="Unhandled evaluation error")

    finally:
        release_conn(conn)
        
#For progress update as the user audio is being evaluated.
#This allows the progress bar to update from 0 - 100%

@router.get("/job/{job_id}")
def get_job(job_id: int):
    
    conn = get_conn()
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT progress, status
                FROM evaluation_jobs
                WHERE id=%s
                """,
                (job_id,),
            )
            row = cursor.fetchone()
            if not row:
                return {"status": "not_found"}

            return {
                "progress": row[0],
                "status": row[1],
            }
    finally:
        release_conn(conn)
        
        
@router.get("/result/{job_id}")
def get_result(job_id: int):
    conn = get_conn()
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT final_score_json
                FROM evaluation_jobs
                WHERE id=%s
                """,
                (job_id,),
            )
            row = cursor.fetchone()

            if not row:
                return {"status": "not_found"}
            return {
                "final_score": row[0]
            }
    finally:
        release_conn(conn)
