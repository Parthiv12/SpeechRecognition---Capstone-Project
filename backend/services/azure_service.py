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
from backend.services.azure_scoring_service import *

#File implemented by Ariq Chowdhury

ENV_PATH = Path(__file__).resolve().parent.parent / ".env"   # backend/.env
load_dotenv(dotenv_path=ENV_PATH)

class AzureService:
    def __init__(self, lang, file, reference_passage_text, session_id, reference_passage_id, isRef):
        self.__file = file
        self.processed = None
        self.__lang = lang
        self.__reference_passage_text = reference_passage_text
        self.__session_id = session_id
        self.__reference_passage_id = reference_passage_id
        self.isRef = isRef

    async def assess(self):
        await self.__preprocess()
        return await self.__pronunciation_assessment_continuous_from_file()
    
    async def __preprocess(self):
        conn = get_conn()
        tmp_abs_path = ""
        try:
            filename = self.__file.filename or ""
            ext = filename.split(".")[-1].lower()

            tmp_dir = os.path.join("backend", "user_audio_upload", "tmp")
            os.makedirs(tmp_dir, exist_ok=True)
            content = await self.__file.read()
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
            self.processed = processed_abs_path
        except Exception as e:
            conn.rollback()
            print("ERROR IN PREPROCESS: ", e)
            raise
        finally:
            release_conn(conn)
            if os.path.exists(tmp_abs_path):
                os.remove(tmp_abs_path)
        

    async def __pronunciation_assessment_continuous_from_file(self):
        """Performs continuous pronunciation assessment asynchronously with input from an audio file.
            See more information at https://aka.ms/csspeech/pa"""

        # Creates an instance of a speech config with specified subscription key and service region.
        speech_config = speechsdk.SpeechConfig(subscription=os.getenv("AZURE_KEY"), region=os.getenv("AZURE_REGION", "eastus"))
        
        # provide a WAV file as an example. Replace it with your own.
        audio_config = speechsdk.audio.AudioConfig(filename=self.processed)
        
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
                "enableMiscue": False
            })
        )
        if enable_prosody_assessment:
            pronunciation_config.enable_prosody_assessment()

        # Creates a speech recognizer using a file as audio input.
        if self.__lang == "EN":
            print("LANG: ", self.__lang)    
        language = 'en-US'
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
            jo = json.loads(json_result)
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

        # we need to convert the reference text to lower case, and split to words, then remove the punctuations.
        import string
        reference_words = [w.strip(string.punctuation) for w in self.__reference_passage_text.lower().split()]

        # For continuous pronunciation assessment mode, the service won't return the words with `Insertion` or `Omission`
        # even if miscue is enabled.
        # We need to compare with the reference text after received all recognized words to get these error words.
        if enable_miscue:
            diff = difflib.SequenceMatcher(None, reference_words, [x.word.lower() for x in recognized_words])
            final_words = []
            for tag, i1, i2, j1, j2 in diff.get_opcodes():
                if tag in ['insert', 'replace']:
                    for word in recognized_words[j1:j2]:
                        if word.error_type == 'None':
                            word._error_type = 'Insertion'
                        final_words.append(word)
                if tag in ['delete', 'replace']:
                    for word_text in reference_words[i1:i2]:
                        word = speechsdk.PronunciationAssessmentWordResult({
                            'Word': word_text,
                            'PronunciationAssessment': {
                                'ErrorType': 'Omission',
                            }
                        })
                        final_words.append(word)
                if tag == 'equal':
                    final_words += recognized_words[j1:j2]
        else:
            final_words = recognized_words

        # We can calculate whole accuracy by averaging
        final_accuracy_scores = []
        for word in final_words:
            if word.error_type == 'Insertion':
                continue
            else:
                final_accuracy_scores.append(word.accuracy_score)
        accuracy_score = sum(final_accuracy_scores) / len(final_accuracy_scores)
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
        prosody_score = sum(prosody_scores) / len(prosody_scores)
        pron_score = accuracy_score * 0.4 + prosody_score * 0.2 + fluency_score * 0.2 + completeness_score * 0.2

            
        if raw_results and not self.isRef:
            print("RAW RESULTS")
            ## Prints refined json, when scoring has been implemented this can be removed.
            print_azure_subset(raw_results[-1])
            AzureScoringService(reference_passage_id=self.__reference_passage_id, reference_passage_text=self.__reference_passage_text, user_audio_json=raw_results[-1])
        
        if self.isRef:
            self.insertInDb(raw_results[-1])

def insertInDb(self, data):
    conn = get_conn()
    try:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO azure_ref_audio_json
                (refence_passage_id, azure_results)
                VALUES (%s, %s, (
                    SELECT COALESCE(MAX(attempt_number), 0) + 1
                    FROM attempts
                    WHERE reference_passage_id = %s
                ));
                """,
                (
                    self.refence_passage_id,
                    data,
                ),
            )
    except Exception as e:
        print("ERROR INSERTING AZURE REF AUDIO RESULTS IN DB: ", e)
        

def print_azure_subset(data):

    # If it's a list
    if isinstance(data, list):
        data = data[0]

    #Outer
    print("\n=== ROOT ===")
    print("Id:", data.get("Id"))
    print("Offset:", data.get("Offset"))
    print("Duration:", data.get("Duration"))
    print("DisplayText:", data.get("DisplayText"))

    for nbest in data.get("NBest", []):
        #NBest
        print("\n--- NBest ---")
        print("Confidence:", nbest.get("Confidence"))
        print("Display:", nbest.get("Display"))

        #PronunciationAssessment
        pa = nbest.get("PronunciationAssessment", {})
        print("\n--- PronunciationAssessment ---")
        print("AccuracyScore:", pa.get("AccuracyScore"))
        print("FluencyScore:", pa.get("FluencyScore"))
        print("CompletenessScore:", pa.get("CompletenessScore"))
        print("PronScore:", pa.get("PronScore"))

        #Words
        for word in nbest.get("Words", []):
            print("\n>>> WORD:", word.get("Word"))
            print("Offset:", word.get("Offset"))
            print("Duration:", word.get("Duration"))

            #Word PronunciationAssessment
            wpa = word.get("PronunciationAssessment", {})
            print("  AccuracyScore:", wpa.get("AccuracyScore"))
            print("  ErrorType:", wpa.get("ErrorType"))

            #Phonemes
            for phoneme in word.get("Phonemes", []):
                print("\n   PHONEME:", phoneme.get("Phoneme"))
                print("   Offset:", phoneme.get("Offset"))
                print("   Duration:", phoneme.get("Duration"))

                #Phoneme PronunciationAssessment
                ppa = phoneme.get("PronunciationAssessment", {})
                print("     AccuracyScore:", ppa.get("AccuracyScore"))

                #NBestPhonemes
                for alt in ppa.get("NBestPhonemes", []):
                    print("       Spoken Phoneme:", alt.get("Phoneme"), "Conf Score:", alt.get("Score"))