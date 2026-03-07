#file by sarah, to preprocess audio
#ffmpeg first converts audio to mono, then silero VAD finds the segmants of speech in the audio, then ffmpeg does the trim and normalization of loudness
#all audios get converted to wav for consistent mfa
from __future__ import annotations
import os
import subprocess
import tempfile
from dataclasses import dataclass
from typing import Optional, List, Tuple

from fastapi import HTTPException

import torch
import wave
import numpy as np

@dataclass
class VadResult:
    has_speech: bool #for validation, detecting if theres any speech at all
    speech_start_s: Optional[float] = None #for trimming leading silence
    speech_end_s: Optional[float] = None #for trimming trailing silence
    speech_segments: Optional[List[Tuple[float, float]]] = None
    speech_ratio: Optional[float] = None #if we decide to reject mostly silent uploads or mostly background noise later


class AudioPreprocessService:
    def __init__(self):
        self._silero_model = None
    
    def _read_pcm16_wav_mono(self, wav_path: str, target_sr: int) -> torch.Tensor:
        with wave.open(wav_path, "rb") as wf:
            channels = wf.getnchannels()
            sampwidth = wf.getsampwidth()
            framerate = wf.getframerate()
            nframes = wf.getnframes()

            if channels != 1:
                raise HTTPException(status_code=500, detail="Internal error: WAV not mono after preprocessing.")
            if sampwidth != 2:
                raise HTTPException(status_code=500, detail="Internal error: WAV not 16-bit PCM after preprocessing.")
            if framerate != target_sr:
                raise HTTPException(status_code=500, detail="Internal error: WAV sample rate mismatch after preprocessing.")

            pcm_bytes = wf.readframes(nframes)
        
        #silero VAD has to work with normalized float waveforms
        audio_i16 = np.frombuffer(pcm_bytes, dtype=np.int16)
        audio_f32 = audio_i16.astype(np.float32) / 32768.0

        return torch.from_numpy(audio_f32)

    def preprocess_reference_audio(
        self,
        input_path: str,
        output_dir: str,
        output_basename: str,
        *,
        vad_threshold: float = 0.5,
        min_speech_s: float = 0.5, #min speech duration requirement
        pad_ms: int = 120, #so first and last sounds dont accidentally get cut off during trimming
        target_sr: int = 16000,
    ) -> tuple[str, VadResult]:
  
        os.makedirs(output_dir, exist_ok=True)
        processed_out = os.path.join(output_dir, f"{output_basename}.wav")

        #make a temp wav file for silero VAD
        with tempfile.TemporaryDirectory() as td:
            std_wav = os.path.join(td, "standard.wav")

            #ffmpeg to standardize audio to wav 16k mono
            self._ffmpeg_decode_to_wav(
                input_path=input_path,
                output_path=std_wav,
                target_sr=target_sr,
            )

            #running VAD
            vad = self._run_silero_vad(
                wav_path=std_wav,
                threshold=vad_threshold,
                target_sr=target_sr,
            )
            #if no speech is detected reject the audio note:add front end side validation later
            if not vad.has_speech or vad.speech_start_s is None or vad.speech_end_s is None:
                raise HTTPException(status_code=400, detail="No speech detected in audio")

            #Check for minimmum required speech duration
            speech_dur = max(0.0, vad.speech_end_s - vad.speech_start_s)
            if speech_dur < min_speech_s:
                raise HTTPException(status_code=400, detail="Speech too short. Please upload a longer reference audio.")

            #Trim based off of VAD results and normalize loudness
            start = max(0.0, vad.speech_start_s - (pad_ms / 1000.0))
            end = vad.speech_end_s + (pad_ms / 1000.0)
            self._ffmpeg_trim_and_normalize(
                input_path=std_wav,
                output_path=processed_out,
                start_s=start,
                end_s=end,
                target_sr=target_sr,
            )

        return processed_out, vad

    def _ffmpeg_decode_to_wav(self, input_path: str, output_path: str, target_sr: int = 16000) -> None:
        cmd = [
            "ffmpeg",
            "-y",
            "-i",
            input_path,
            "-ac",
            "1",
            "-ar",
            str(target_sr),
            "-c:a",
            "pcm_s16le",
            output_path,
        ]
        self._run_cmd(cmd, "Failed to decode audio.")

    def _ffmpeg_trim_and_normalize(
        self,
        input_path: str,
        output_path: str,
        start_s: float,
        end_s: float,
        target_sr: int = 16000,
    ) -> None:
        duration = max(0.05, end_s - start_s)

        cmd = [
            "ffmpeg",
            "-y",
            "-ss",
            f"{start_s:.3f}",
            "-t",
            f"{duration:.3f}",
            "-i",
            input_path,
            "-af",
            "loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ac",
            "1",
            "-ar",
            str(target_sr),
            "-c:a",
            "pcm_s16le",
            output_path,
        ]
        self._run_cmd(cmd, "Failed to trim/normalize audio.")

    def _run_cmd(self, cmd: list[str], err_msg: str) -> None:
        try:
            p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            #if ffmpeg fails, capture the last 800 characters of the error msg
            if p.returncode != 0:
                tail = (p.stderr or "")[-800:]
                raise HTTPException(status_code=400, detail=f"{err_msg} {tail}")
        except FileNotFoundError:
            raise HTTPException(status_code=500, detail="ffmpeg is not installed or not on PATH.")
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(status_code=500, detail=err_msg)
  
    #Silero VAD
    def _load_silero(self):
        if self._silero_model is None:
            self._silero_model, utils = torch.hub.load(
                repo_or_dir="snakers4/silero-vad",
                model="silero_vad",
                force_reload=False,
                onnx=False,
            )
            (self._get_speech_timestamps, _, self._read_audio, _, _) = utils
            self._silero_model.eval()

    def _run_silero_vad(self, wav_path: str, threshold: float = 0.5, target_sr: int = 16000) -> VadResult:
        self._load_silero()

        wav = self._read_pcm16_wav_mono(wav_path, target_sr)

        timestamps = self._get_speech_timestamps(
            wav,
            self._silero_model,
            threshold=threshold,
            sampling_rate=target_sr,
        )

        if not timestamps:
            return VadResult(has_speech=False, speech_segments=[], speech_ratio=0.0)

        segs = []
        total_speech = 0.0

        for t in timestamps:
            start_s = float(t["start"]) / target_sr
            end_s = float(t["end"]) / target_sr
            if end_s > start_s:
                segs.append((start_s, end_s))
                total_speech += (end_s - start_s)

        #Get file duration
        dur = float(wav.numel()) / float(target_sr)
        speech_start = segs[0][0]
        speech_end = segs[-1][1]
        ratio = (total_speech / dur) if dur > 0 else None
    
        return VadResult(
            has_speech=True,
            speech_start_s=speech_start,
            speech_end_s=speech_end,
            speech_segments=segs,
            speech_ratio=ratio,
        )