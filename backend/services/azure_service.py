# This file handles Azure pronunciation assessment processing in the SpeechMatch backend.
#
# It provides services and helpers for:
# - Running Azure pronunciation assessment on user audio through AzureService
# - Normalizing recognized words and comparing Azure output with ASR output
# - Rescuing insertion words that Azure pronunciation assessment may miss
# - Building structured Azure payloads for reference audio analysis
# - Combining raw Azure results into a format the rest of the backend can use
#
# Ariq implemented the core AzureService pronunciation assessment flow.
# Sarah implemented reference-audio Azure processing and payload construction.
# Angelo implemented helper functions near the top of the file for normalization, similarity matching,
# and insertion rescue.

import os
from pathlib import Path
from dotenv import load_dotenv
import azure.cognitiveservices.speech as speechsdk
import json
import time 
import difflib
import uuid
from backend.services.audio_preprocess_service import *
from backend.db_connection.db import *

import string
from backend.services.azure_scoring_service import *

RESCUE_INSERTION_SIM_THRESHOLD = 0.52 # Similarity threshold for rescuing ASR insertions that PA missed

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"   # backend/.env
load_dotenv(dotenv_path=ENV_PATH)

# Added by Angelo
def _norm_word(text):
    return str(text or "").strip(string.punctuation).lower() # Removes punctuation and converting to lowercase

# Added by Angelo
def _normalize_word_list(words):
    normalized = []
    for w in words:
        if hasattr(w, "word"):
            w = w.word
        w = _norm_word(w)
        if w:
            normalized.append(w)
    return normalized

# Added by Sarah: normalizes ASR tokens for consistent storage and comparison
def _normalize_tokens(words):
    return [
        _norm_word(w)
        for w in words
        if _norm_word(w)
    ]

# Added by Angelo
def _get_error_type(word_obj):
    return getattr(word_obj, "error_type", None) or getattr(word_obj, "_error_type", None)

# Added by Angelo
def _word_similarity(a, b):
    a = _norm_word(a)
    b = _norm_word(b)
    if not a or not b:
        return 0.0
    return difflib.SequenceMatcher(None, a, b).ratio()

# Added by Angelo:
def _find_next_similar_index(target_word, candidate_words, start_idx, threshold=RESCUE_INSERTION_SIM_THRESHOLD):
    best_idx = None
    best_score = threshold

    for idx in range(start_idx, len(candidate_words)):
        score = _word_similarity(target_word, candidate_words[idx])
        if score >= best_score:
            best_idx = idx
            best_score = score

    return best_idx

# Added by Angelo
def _make_insertion_word(word_text):
    word = speechsdk.PronunciationAssessmentWordResult({
        "Word": word_text,
        "PronunciationAssessment": {
            "ErrorType": "Insertion"
        }
    })
    word._error_type = "Insertion"
    return word

# Added by Angelo
def _collect_asr_only_insertions(pa_words, asr_words):
    rescued = []
    diff = difflib.SequenceMatcher(None, pa_words, asr_words)

    for tag, i1, i2, j1, j2 in diff.get_opcodes():
        pa_block = pa_words[i1:i2]
        asr_block = asr_words[j1:j2]

        if tag == "insert":
            # Plain ASR sometimes catches filler/extra words that pronunciation
            # assessment omits entirely, so preserve them at the current slot
            for w in asr_block:
                rescued.append((i1, w))

        elif tag == "replace" and len(asr_block) > 0:
            cursor = 0
            matched_all_pa = True

            for pa_word in pa_block:
                # Walk the ASR block left-to-right so we only rescue words that
                # appear between the closest pronunciation-assessment matches
                match_idx = _find_next_similar_index(pa_word, asr_block, cursor)

                if match_idx is None:
                    matched_all_pa = False
                    continue

                for extra_word in asr_block[cursor:match_idx]:
                    rescued.append((i1, extra_word))

                cursor = match_idx + 1

            if matched_all_pa:
                for extra_word in asr_block[cursor:]:
                    rescued.append((i1 + len(pa_block), extra_word))

    return rescued

# Added by Angelo
def _inject_rescued_insertions(final_words, rescued_insertions):
    if not rescued_insertions:
        return final_words

    by_pos = {}
    for pos, word_text in rescued_insertions:
        by_pos.setdefault(pos, []).append(_make_insertion_word(word_text))

    out = []
    pa_pos = 0

    for fw in final_words:
        err = _get_error_type(fw)

        if err != "Omission":
            # Omission placeholders do not use an Azure word slot, so only
            # advance the insertion cursor on words that came from speech
            if pa_pos in by_pos:
                out.extend(by_pos.pop(pa_pos))
            out.append(fw)
            pa_pos += 1
        else:
            out.append(fw)

    if pa_pos in by_pos:
        out.extend(by_pos.pop(pa_pos))

    for pos in sorted(by_pos):
        out.extend(by_pos[pos])

    return out

class AzureService:
    def __init__(self, lang, reference_passage_text, session_id, reference_passage_id, filebytes, filename, job_id=None,):
        # self.__file = file
        self.__filename = filename
        self.__filebytes = filebytes
        self.processed = None
        self.attempt_id = None
        self.__lang = lang
        self.__reference_passage_text = reference_passage_text
        self.__session_id = session_id
        self.__reference_passage_id = reference_passage_id
        self.job_id = job_id

    async def assess(self):
        await self.__preprocess()
        return await self.__pronunciation_assessment_continuous_from_file()
    
    def _update_job(self, progress, status="processing"):
        if not self.job_id:
            return 
        
        conn = get_conn()
        try:
            conn.autocommit = True
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                        UPDATE evaluation_jobs
                        SET progress=%s, status=%s
                        WHERE id=%s
                    """,
                    (progress, status, self.job_id),
                )
            conn.commit()
        finally:
            release_conn(conn)
    
    async def __preprocess(self):
        conn = get_conn()
        tmp_abs_path = ""
        try:
            filename = self.__filename or ""
            ext = filename.split(".")[-1].lower()

            tmp_dir = os.path.join("backend", "user_audio_upload", "tmp")
            os.makedirs(tmp_dir, exist_ok=True)
            content = self.__filebytes
            print("SIZE OF RECORDING: ", len(content))
            if len(content) < 2000:  
                raise HTTPException(status_code=400, detail="Recording too short")
            tmp_name = f"{uuid.uuid4().hex}.{ext}"
            tmp_abs_path = os.path.join(tmp_dir, tmp_name)
            with open(tmp_abs_path, "wb") as f:
                f.write(content)

            uploads_dir = os.path.join("backend", "user_audio_upload")
            os.makedirs(uploads_dir, exist_ok=True)

            out_base = uuid.uuid4().hex
            pre = AudioPreprocessService()
            
            processed_abs_path, _vad = pre.preprocess_reference_audio(
                input_path=tmp_abs_path,
                output_dir=uploads_dir,
                output_basename=out_base,
            )
            processed_filename = os.path.basename(processed_abs_path)
            processed_audio_url = f"/user_audio_upload/{processed_filename}"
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
                    (
                        self.__session_id,
                        self.__reference_passage_id,
                        processed_filename,
                        self.__session_id,
                    ),
                )
                attempt_id = cursor.fetchone()[0]
                conn.commit()
                print("ATTEMPT ID: ", attempt_id)
                self.attempt_id = attempt_id
                self._update_job(30)
                print("UPDATED JOB TO 30")
            self.processed = processed_abs_path
        except Exception as e:
            conn.rollback()
            if self.job_id:
                self._update_job(0, "error")
            print("ERROR IN PREPROCESS: ", e)
            raise
        finally:
            release_conn(conn)
            if os.path.exists(tmp_abs_path):
                os.remove(tmp_abs_path)
        

    #Azure audio assessment
    #Ariq
    #Edited by Angelo
    async def __pronunciation_assessment_continuous_from_file(self):
        """Performs continuous pronunciation assessment asynchronously with input from an audio file.
            See more information at https://aka.ms/csspeech/pa"""

        # Creates an instance of a speech config with specified subscription key and service region.
        speech_config = speechsdk.SpeechConfig(subscription=os.getenv("AZURE_KEY"), region=os.getenv("AZURE_REGION", "eastus"))
        
        # provide a WAV file as an example. Replace it with your own.
        audio_config = speechsdk.audio.AudioConfig(filename=self.processed)
        reference_words = [w.strip(string.punctuation) for w in self.__reference_passage_text.lower().split()]
        print("REFERENCE:", reference_words)

        language = 'en-US' if (self.__lang or '').upper() == 'EN' else 'es-ES'
        asr_recognizer = speechsdk.SpeechRecognizer(
            speech_config=speech_config,
            language=language,
            audio_config=speechsdk.audio.AudioConfig(filename=self.processed),
        )
        asr_texts = []
        asr_done = False

        def asr_recognized(evt):
            if evt.result.text:
                asr_texts.append(evt.result.text)

        def asr_stop(_):
            nonlocal asr_done
            asr_done = True

        asr_recognizer.recognized.connect(asr_recognized)
        asr_recognizer.session_stopped.connect(asr_stop)
        asr_recognizer.canceled.connect(asr_stop)
        asr_recognizer.start_continuous_recognition()
        while not asr_done:
            time.sleep(0.5)
        asr_recognizer.stop_continuous_recognition()

        actual_words = [
            w.strip(string.punctuation).lower()
            for text in asr_texts
            for w in text.split()
            if w.strip(string.punctuation)
        ]
        print("ACTUAL (ASR pass):", actual_words)
        self._update_job(65)
        print("UPDATED JOB TO 65")
        # create pronunciation assessment config, set grading system, granularity and if enable miscue based on your requirement.
        
        enable_miscue = True
        enable_prosody_assessment = True
        pronunciation_config = speechsdk.PronunciationAssessmentConfig(
            json_string=json.dumps({
                "referenceText": self.__reference_passage_text,
                "gradingSystem": "HundredMark",
                "granularity": "Phoneme",
                "phonemeAlphabet": "IPA",
                "nBestPhonemeCount": 5,
                "enableMiscue": True
            })
        )
        if enable_prosody_assessment:
            pronunciation_config.enable_prosody_assessment()

        # Creates a speech recognizer using a file as audio input.
        print("LANG: ", self.__lang)
            
        speech_recognizer = speechsdk.SpeechRecognizer(speech_config=speech_config, language=language, audio_config=audio_config)
        
        
        # apply pronunciation assessment config to speech recognizer
        pronunciation_config.apply_to(speech_recognizer)

        done = False
        recognized_words = []
        fluency_scores = []
        prosody_scores = []
        durations = []
        raw_results = []

        def stop_cb(evt: speechsdk.SessionEventArgs):
            """callback that signals to stop continuous recognition upon receiving an event `evt`"""
            print('CLOSING on {}'.format(evt))
            nonlocal done
            done = True

        def recognized(evt: speechsdk.SpeechRecognitionEventArgs):
            print('pronunciation assessment for: {}'.format(evt.result.text))
            pronunciation_result = speechsdk.PronunciationAssessmentResult(evt.result)
            print('    Accuracy score: {}, pronunciation score: {}, completeness score : {}, fluency score: {}, prosody score: {}'.format(
                pronunciation_result.accuracy_score, pronunciation_result.pronunciation_score,
                pronunciation_result.completeness_score, pronunciation_result.fluency_score, pronunciation_result.prosody_score
            ))
            nonlocal recognized_words, fluency_scores, durations, prosody_scores
            recognized_words += pronunciation_result.words
            fluency_scores.append(pronunciation_result.fluency_score)
            prosody_scores.append(pronunciation_result.prosody_score)
            json_result = evt.result.properties.get(speechsdk.PropertyId.SpeechServiceResponse_JsonResult)
            print("RAW JSON SAMPLE: ", json_result[:2000] if json_result else "NONE")
            if isinstance(json_result, bytes):
                json_result = json_result.decode("utf-8")
            jo = json.loads(json_result, strict=False)
            raw_results.append(jo)
            nb = jo['NBest'][0]
            durations.append(sum([int(w['Duration']) for w in nb['Words']]))

        # Connect callbacks to the events fired by the speech recognizer
        speech_recognizer.recognized.connect(recognized)
        speech_recognizer.session_started.connect(lambda evt: print('SESSION STARTED: {}'.format(evt)))
        speech_recognizer.session_stopped.connect(lambda evt: print('SESSION STOPPED {}'.format(evt)))
        speech_recognizer.canceled.connect(lambda evt: print('CANCELED {}'.format(evt)))
        # stop continuous recognition on either session stopped or canceled events
        speech_recognizer.session_stopped.connect(stop_cb)
        speech_recognizer.canceled.connect(stop_cb)

        # Start continuous pronunciation assessment
        speech_recognizer.start_continuous_recognition()
        while not done:
            time.sleep(.5)

        speech_recognizer.stop_continuous_recognition()

        # Added by Angelo: Uses pronunciation assessment words as main alignment
        # b/c they are usually more stable than the plain ASR transcript
        pa_words = _normalize_word_list(recognized_words)
        if not actual_words and pa_words:
            actual_words = pa_words

        print("ACTUAL (PA backbone):", pa_words)
        print("ACTUAL (final):", actual_words)
        self._update_job(80)
        print("UPDATED JOB TO 80")
        if enable_miscue:
            final_words = []
            if pa_words:
                diff = difflib.SequenceMatcher(None, reference_words, pa_words)
                for tag, i1, i2, j1, j2 in diff.get_opcodes():
                    if tag in ("insert", "replace"):
                        for word_obj in recognized_words[j1:j2]:
                            if _get_error_type(word_obj) in (None, "None"):
                                word_obj._error_type = "Insertion"
                            final_words.append(word_obj)

                    if tag in ("delete", "replace"):
                        for word_text in reference_words[i1:i2]:
                            final_words.append(
                                speechsdk.PronunciationAssessmentWordResult({
                                    "Word": word_text,
                                    "PronunciationAssessment": {
                                        "ErrorType": "Omission",
                                    }
                                })
                            )

                    if tag == "equal":
                        final_words += recognized_words[j1:j2]

                # Re-attach insertions the plain ASR pass saw even when Azure PA
                # chose a cleaner alignment and dropped them from `recognized_words`.
                rescued_insertions = _collect_asr_only_insertions(pa_words, actual_words)
                if rescued_insertions:
                    print("RESCUED ASR-ONLY INSERTIONS:", rescued_insertions)
                    final_words = _inject_rescued_insertions(final_words, rescued_insertions)
            else:
                diff = difflib.SequenceMatcher(None, reference_words, actual_words)
                for tag, i1, i2, j1, j2 in diff.get_opcodes():
                    if tag in ("insert", "replace"):
                        for word_text in actual_words[j1:j2]:
                            final_words.append(
                                speechsdk.PronunciationAssessmentWordResult({
                                    "Word": word_text,
                                    "PronunciationAssessment": {
                                        "ErrorType": "Insertion"
                                    }
                                })
                            )

                    if tag in ("delete", "replace"):
                        for word_text in reference_words[i1:i2]:
                            final_words.append(
                                speechsdk.PronunciationAssessmentWordResult({
                                    "Word": word_text,
                                    "PronunciationAssessment": {
                                        "ErrorType": "Omission",
                                    }
                                })
                            )
        else:
            final_words = recognized_words

        # We can calculate whole accuracy by averaging
        final_accuracy_scores = []
        for word in final_words:
            error_type = _get_error_type(word)
            accuracy = getattr(word, "accuracy_score", None)
            if error_type == "Insertion" or accuracy is None:
                continue
            final_accuracy_scores.append(accuracy)
        accuracy_score = sum(final_accuracy_scores) / len(final_accuracy_scores) if final_accuracy_scores else 0.0
        # Re-calculate fluency score
        fluency_score = sum([x * y for (x, y) in zip(fluency_scores, durations)]) / sum(durations)
        total_duration = sum(durations)

        if total_duration > 0:
            fluency_score = sum([x * y for (x, y) in zip(fluency_scores, durations)]) / total_duration
        else:
            fluency_score = 0.0
        # Calculate whole completeness score
        completeness_score = len([w for w in recognized_words if w.error_type == "None"]) / len(reference_words) * 100
        completeness_score = completeness_score if completeness_score <= 100 else 100
        # Re-calculate prosody score
        valid_prosody_scores = [p for p in prosody_scores if p is not None] #sarah- prevents azure from crashing if no prosody score is returned
        prosody_score = sum(valid_prosody_scores) / len(valid_prosody_scores) if valid_prosody_scores else 0.0  
        pron_score = accuracy_score * 0.4 + prosody_score * 0.2 + fluency_score * 0.2 + completeness_score * 0.2

            
        if raw_results:
            print("RAW RESULTS")
            ## Prints refined json, when scoring has been implemented this can be removed.
            output = combine_final_raw(final_words, raw_results[-1])
            self._update_job(95)
            print("UPDATED JOB TO 95")
            scoring_service = AzureScoringService(
                attempt_id=self.attempt_id,    
                reference_passage_id=self.__reference_passage_id,
                user_audio_json=output,
                reference_passage_text=self.__reference_passage_text,
                actual_text=actual_words,
                asr_pass=actual_words
            )
            result = scoring_service.getScore()
            conn = get_conn()
            try:
                with conn.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE attempts
                        SET score = %s
                        WHERE id = %s
                        """,
                        (result['overall_accuracy'], self.attempt_id),
                        
                    )
                #conn.commit()
                _update_reference_passage_difficulty(conn, int(self.__reference_passage_id))
                conn.commit()
            except Exception as e:
                conn.rollback()
                print("ERROR UPDATIN ATTEMPTS WITH SCORE: ", e)
                raise
            finally:
                release_conn(conn)
            if isinstance(result, dict):
                result["attempt_id"] = self.attempt_id
            conn = get_conn()
            with conn.cursor() as cursor:
                cursor.execute(
                    """
                        UPDATE evaluation_jobs
                        SET PROGRESS=100,
                        status='done',
                        final_score_json=%s
                        WHERE id=%s
                    """,
                    (json.dumps(result), self.job_id)
                )
            release_conn(conn)
            return result

        return None
    
# Added by Sarah: Update reference passage difficulty based on avg attempt scores 
# allowing difficulty to adapt dynamically based on user performance.
def _update_reference_passage_difficulty(conn, reference_passage_id: int):
    with conn.cursor() as cursor:
        cursor.execute(
            """
            SELECT source
            FROM reference_passages
            WHERE id = %s
            """,
            (reference_passage_id,),
        )
        row = cursor.fetchone()
        if not row:
            return

        source = (row[0] or "").strip().lower()
        if source != "user":
            return
        
        cursor.execute(
            """
            SELECT AVG(score)
            FROM attempts
            WHERE reference_passage_id = %s
              AND score IS NOT NULL
            """,
            (reference_passage_id,),
        )
        avg_row = cursor.fetchone()
        avg_score = float(avg_row[0]) if avg_row and avg_row[0] is not None else None

        if avg_score is None:
            return

        print("AVG SCORE:", avg_score)

        new_difficulty = "easy" if avg_score >= 80 else "challenging"
        print("NEW DIFFICULTY:", new_difficulty)

        cursor.execute(
            """
            UPDATE reference_passages
            SET difficulty = %s
            WHERE id = %s
            """,
            (new_difficulty, reference_passage_id),
        )

def combine_final_raw(final_words, raw_json):
    azure_words = list(raw_json["NBest"][0]["Words"])
    azure_idx = 0
    output = []

    def _lower_raw(word_info):
        return str(word_info.get("Word") or "").strip().lower()

    for fw in final_words:
        word_text = _norm_word(getattr(fw, "word", ""))
        error_type = _get_error_type(fw)
        
        azure_info = None

        if error_type != "Omission":
            # Final_words and raw Azure words stay in the same order
            if azure_idx < len(azure_words) and _lower_raw(azure_words[azure_idx]) == word_text:
                azure_info = azure_words[azure_idx]
                azure_idx += 1
            else:
                # Recovery if synthetic words or repeated tokens shifted alignment
                # Keep insertion recovery local so repeated words do not jump too
                # far forward and steal phoneme/duration data from later tokens
                lookahead_limit = len(azure_words) if error_type != "Insertion" else min(azure_idx + 3, len(azure_words))
                for k in range(azure_idx, lookahead_limit):
                    if _lower_raw(azure_words[k]) == word_text:
                        azure_info = azure_words[k]
                        azure_idx = k + 1
                        break
        


        output.append({
            "word": getattr(fw, "word", None),
            "error_type": error_type,
            "accuracy_score": getattr(fw, "accuracy_score", None),
            "duration": azure_info["Duration"] if azure_info else None,
            "phonemes": azure_info["Phonemes"] if azure_info else None,
        })
    return output

    
    

# Added by Sarah: Azure for the reference audio 
# Builds the structured Azure reference payload used for database storage.
# Uses the same scoring logic as the user azure service Ariq implemented to ensure consistency
def _build_reference_azure_payload(raw_results, recognized_words, reference_text, fluency_scores, prosody_scores, durations, enable_miscue=True, asr_words=None):
    
    # Normalize the reference passage text
    reference_words = [w.strip(string.punctuation) for w in reference_text.lower().split()]

    # Align the reference words with recognized words
    if enable_miscue:
        diff = difflib.SequenceMatcher(None, reference_words, [x.word.lower() for x in recognized_words])
        final_words = []
        #added words
        for tag, i1, i2, j1, j2 in diff.get_opcodes():
            if tag in ["insert", "replace"]:
                for word in recognized_words[j1:j2]:
                    if word.error_type == "None":
                        word._error_type = "Insertion"
                    final_words.append(word)
            # Skipped words
            if tag in ["delete", "replace"]:
                for word_text in reference_words[i1:i2]:
                    word = speechsdk.PronunciationAssessmentWordResult({
                        "Word": word_text,
                        "PronunciationAssessment": {
                            "ErrorType": "Omission",
                        }
                    })
                    final_words.append(word)
            # Correct matched words
            if tag == "equal":
                final_words += recognized_words[j1:j2]
    else:
        final_words = recognized_words
    
    # Calculate the accuracy score but ignore scoring on extra inserted words and omissions
    final_accuracy_scores = []
    for word in final_words:
        if word.error_type == "Insertion":
            continue
        accuracy = getattr(word, "accuracy_score", None)
        if accuracy is None:
            continue
        final_accuracy_scores.append(accuracy)

    accuracy_score = (
        sum(final_accuracy_scores) / len(final_accuracy_scores)
        if final_accuracy_scores else 0.0
    )

    total_duration = sum(durations)
    fluency_score = (
        sum([x * y for (x, y) in zip(fluency_scores, durations)]) / total_duration
        if total_duration > 0 else 0.0
    )

    completeness_score = (
        len([w for w in recognized_words if w.error_type == "None"]) / len(reference_words) * 100
        if reference_words else 0.0
    )
    completeness_score = completeness_score if completeness_score <= 100 else 100

    valid_prosody = [p for p in prosody_scores if p is not None]
    prosody_score = (
        sum(valid_prosody) / len(valid_prosody)
        if valid_prosody else 0.0
    )

    pron_score = (
        accuracy_score * 0.4
        + prosody_score * 0.2
        + fluency_score * 0.2
        + completeness_score * 0.2
    )
    # Return raw azure output and calculated scores
    recognized_text = " ".join(
        [getattr(w, "word", "") for w in recognized_words if getattr(w, "word", None)]
    )

    # Store a normalized ASR transcript alongside Azure scores for later fallback logic in mispronounciation
    # in cases where phoneme labels are unavailable
    normalized_asr_words = _normalize_tokens(asr_words or recognized_text.split())

    return {
        "reference_text": reference_text,
        "recognized_text": recognized_text,
        "asr_text": " ".join(normalized_asr_words),
        "asr_words": normalized_asr_words, # useful for languages that don't print phonemes
        "scores": {
            "accuracy_score": accuracy_score,
            "fluency_score": fluency_score,
            "completeness_score": completeness_score,
            "pronunciation_score": pron_score,
        },
        "raw_results": raw_results,
    }

# Runs Azure pronunciation assessment on reference audio (not user attempts).
# Performs an ASR pass to capture normalized reference words, then runs
# pronunciation assessment and builds a structured payload for storage
# in the reference_azure table.
async def run_azure_on_reference(audio_path: str, reference_text: str, lang: str):
    speech_config = speechsdk.SpeechConfig(
        subscription=os.getenv("AZURE_KEY"),
        region=os.getenv("AZURE_REGION", "eastus")
    )

    audio_config = speechsdk.audio.AudioConfig(filename=audio_path)

    enable_miscue = True
    enable_prosody_assessment = True

    # Configure azure assessment to return phoneme level deails and miscue detection
    language = "en-US" if (lang or "").upper() == "EN" else "es-ES"
    pronunciation_config = speechsdk.PronunciationAssessmentConfig(
        json_string=json.dumps({
            "referenceText": reference_text,
            "gradingSystem": "HundredMark",
            "granularity": "Phoneme",
            "phonemeAlphabet": "IPA",
            "nBestPhonemeCount": 5,
            "enableMiscue": True
        })
    )

    if enable_prosody_assessment:
        pronunciation_config.enable_prosody_assessment()

    language = "en-US" if (lang or "").upper() == "EN" else "es-ES"
    print(f"REFERENCE AZURE: lang param={lang!r}, resolved={language}")

    # ASR pass for storing reference transcript words
    asr_recognizer = speechsdk.SpeechRecognizer(
        speech_config=speech_config,
        language=language,
        audio_config=speechsdk.audio.AudioConfig(filename=audio_path),
    )

    asr_texts = []
    asr_done = False

    def asr_recognized(evt):
        if evt.result.text:
            asr_texts.append(evt.result.text)

    def asr_stop(_):
        nonlocal asr_done
        asr_done = True

    asr_recognizer.recognized.connect(asr_recognized)
    asr_recognizer.session_stopped.connect(asr_stop)
    asr_recognizer.canceled.connect(asr_stop)

    asr_recognizer.start_continuous_recognition()
    while not asr_done:
        time.sleep(0.5)
    asr_recognizer.stop_continuous_recognition()

    reference_asr_words = [
        w.strip(string.punctuation).lower()
        for text in asr_texts
        for w in text.split()
        if w.strip(string.punctuation)
    ]

    print("REFERENCE ASR WORDS:", reference_asr_words)

    # Second pass: run Azure pronunciation assessment on the same reference audio
    # to collect scoring, phoneme, and raw result details
    speech_recognizer = speechsdk.SpeechRecognizer(
        speech_config=speech_config,
        language=language,
        audio_config=audio_config
    )

    pronunciation_config.apply_to(speech_recognizer)

    done = False
    recognized_words = []
    fluency_scores = []
    prosody_scores = []
    durations = []
    raw_results = []

    def stop_cb(evt):
        nonlocal done
        done = True

    # Collecting SDK word objectd and raw azure json 
    # Sdk words have word level accuracy score and error type
    # Raw json has the other details
    def recognized(evt):
        pronunciation_result = speechsdk.PronunciationAssessmentResult(evt.result)

        nonlocal recognized_words, fluency_scores, durations, prosody_scores
        recognized_words += pronunciation_result.words
        fluency_scores.append(pronunciation_result.fluency_score)
        prosody_scores.append(pronunciation_result.prosody_score)
       
        # Capture the raw Azure JSON for terminal output and the json extraction
        json_result = evt.result.properties.get(
            speechsdk.PropertyId.SpeechServiceResponse_JsonResult
        )
        if isinstance(json_result, bytes):
            json_result = json_result.decode("utf-8")
        if json_result:
            jo = json.loads(json_result, strict=False)
            raw_results.append(jo)

            nb = jo["NBest"][0]
            durations.append(sum([int(w["Duration"]) for w in nb["Words"]]))

    speech_recognizer.recognized.connect(recognized)

    # Debug logs
    speech_recognizer.session_started.connect(lambda evt: print("REFERENCE SESSION STARTED:", evt))
    speech_recognizer.session_stopped.connect(lambda evt: print("REFERENCE SESSION STOPPED:", evt))
    def ref_canceled(evt):
        details = evt.result.cancellation_details
        print(f"REFERENCE CANCELED: reason={details.reason}, error={details.error_details}")
    speech_recognizer.canceled.connect(ref_canceled)
    speech_recognizer.session_stopped.connect(stop_cb)
    speech_recognizer.canceled.connect(stop_cb)

    speech_recognizer.start_continuous_recognition()
    while not done:
        time.sleep(0.5)
    speech_recognizer.stop_continuous_recognition()

    if not raw_results:
        print("WARNING: Azure recognized nothing for reference audio")
        return None

    # Build the payload for db table storage
    payload = _build_reference_azure_payload(
        raw_results=raw_results,
        recognized_words=recognized_words,
        reference_text=reference_text,
        prosody_scores=prosody_scores,
        fluency_scores=fluency_scores,
        durations=durations,
        enable_miscue=enable_miscue,
        asr_words=reference_asr_words,
    )

    terminal_view = extract_terminal_view(payload, recognized_words)

    # For printing terminal output
    print("REFERENCE TERMINAL VIEW:")
    print(json.dumps(terminal_view, indent=2, ensure_ascii=False))

    return terminal_view
    
# Added by Sarah: converts Azure raw results and SDK word objects into a structured JSON format
def extract_terminal_view(reference_azure_json, recognized_words):
    raw = reference_azure_json["raw_results"][-1]
    nbest = raw["NBest"][0]

    result = {
        "root": {
            "Id": raw.get("Id"),
            "Offset": raw.get("Offset"),
            "Duration": raw.get("Duration"),
            "DisplayText": raw.get("DisplayText"),
        },
        "nbest": {
            "Confidence": nbest.get("Confidence"),
            "Display": nbest.get("Display"),
        },
        "pronunciation_assessment": nbest.get("PronunciationAssessment", {}),
        "asr_text": reference_azure_json.get("asr_text", ""),
        "asr_words": reference_azure_json.get("asr_words", []), # important for languages that don't print phonemes
        "words": [],
    }
    
    sdk_words = list(recognized_words)

    for i, word in enumerate(nbest.get("Words", [])):
        sdk_word = sdk_words[i] if i < len(sdk_words) else None

        word_entry = {
            "Word": word.get("Word"),
            "Offset": word.get("Offset"),
            "Duration": word.get("Duration"),
            "AccuracyScore": getattr(sdk_word, "accuracy_score", None),
            "ErrorType": getattr(sdk_word, "error_type", None),
            "Phonemes": [],
        }

        for phoneme in word.get("Phonemes", []):
            phoneme_entry = {
                "Phoneme": phoneme.get("Phoneme"),
                "Offset": phoneme.get("Offset"),
                "Duration": phoneme.get("Duration"),
                "AccuracyScore": phoneme.get("PronunciationAssessment", {}).get("AccuracyScore"),
                "NBestPhonemes": phoneme.get("PronunciationAssessment", {}).get("NBestPhonemes", []),
            }
            word_entry["Phonemes"].append(phoneme_entry)

        result["words"].append(word_entry)

    return result
