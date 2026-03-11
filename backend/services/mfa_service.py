#file by sarah
#for running mfa and converting the text grid output to json 
#edits by Angelo for Align-one and Aosk implementation
from __future__ import annotations
import os
import json
import subprocess
import tempfile
from typing import Any, Dict, List
from fastapi import HTTPException


class MFAService:
    """
    Don't forget to install MFA, as well as:
    - Install one dictionary and acoustic model per language
    - Configure the paths in the backend .env for each language
    model and dictionary used
    """

    def __init__(self, language_code: str):
        self.language_code = (language_code or "").strip().upper()

    #run mfa on preprocessed wav file and passage text
    def run_alignment(
        self,
        audio_wav_path: str,
        transcript_text: str,
    ) -> Dict[str, Any]:
        dict_path, model_path = self._resolve_models() #get the acoustic model and dict paths

        #temp working directory
        with tempfile.TemporaryDirectory() as td:
            txt_path = os.path.join(td, "utt.txt")
            out_path = os.path.join(td, "utt.TextGrid")

            with open(txt_path, "w", encoding="utf-8") as f:
                f.write((transcript_text or "").strip() + "\n")

            mfa_exe = os.environ.get("MFA_EXE", "mfa")

            # align_one is built for a single utterance and should be much faster
            cmd = [
                mfa_exe,
                "align_one",
                audio_wav_path,
                txt_path,
                dict_path,
                model_path,
                out_path,
                "--clean",
                "--single_speaker",
                "--num_jobs",
                "1",
                "--output_format",
                "long_textgrid",
            ]

            self._run_cmd(cmd, "MFA alignment failed.")

            if not os.path.exists(out_path):
                raise HTTPException(status_code=400, detail="MFA didn't produce a TextGrid output.")

            return self._textgrid_to_json(out_path)

    def _resolve_models(self) -> tuple[str, str]:
        #add more elif blocks for additional languages
        if self.language_code in ("EN", "ENG", "ENGLISH"):
            dict_path = os.environ.get("MFA_EN_DICT")
            model_path = os.environ.get("MFA_EN_MODEL")
        elif self.language_code in ("ES", "SPA", "SPANISH"):
            dict_path = os.environ.get("MFA_ES_DICT")
            model_path = os.environ.get("MFA_ES_MODEL")
        else:
            raise HTTPException(
                status_code=400,
                detail=f"No MFA model configured for language {self.language_code}",
            )

        if not dict_path or not model_path:
            raise HTTPException(
                status_code=500,
                detail=f"MFA paths missing for {self.language_code}. Set MFA_LANG_DICT and MFA_LANG_MODEL in backend .env",
            )
        if not os.path.exists(dict_path):
            raise HTTPException(status_code=500, detail=f"MFA dictionary not found: {dict_path}")
        if not os.path.exists(model_path):
            raise HTTPException(status_code=500, detail=f"MFA acoustic model not found: {model_path}")

        return dict_path, model_path

    def _run_cmd(self, cmd: list[str], err_msg: str) -> None:
        try:
            p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            #if MFA fails, capture the last 1200 characters of the error msg
            if p.returncode != 0:
                tail = (p.stderr or "")[-1200:]
                raise HTTPException(status_code=400, detail=f"{err_msg} {tail}")
        except FileNotFoundError:
            raise HTTPException(status_code=500, detail="MFA is not installed or `mfa` is not on PATH.")
        except HTTPException:
            raise
        except Exception:
            raise HTTPException(status_code=500, detail=err_msg)

    
    #for parsing textgrid output from MFA to json format
    def _textgrid_to_json(self, tg_path: str) -> Dict[str, Any]:
        #reads file, removes whitespace and stores as list of strings
        with open(tg_path, "r", encoding="utf-8", errors="ignore") as f:
            lines = [ln.strip() for ln in f.readlines()]

        tiers: List[Dict[str, Any]] = []
        i = 0
        current_tier = None
        intervals = None

        def read_value(prefix: str, line: str) -> str:
            if not line.startswith(prefix):
                return ""
            val = line.split("=", 1)[1].strip()
            if val.startswith('"') and val.endswith('"'):
                val = val[1:-1]
            return val

        while i < len(lines):
            ln = lines[i]

            if ln.startswith("item [") and current_tier is not None:
                if intervals is not None:
                    current_tier["intervals"] = intervals
                tiers.append(current_tier)
                current_tier = None
                intervals = None

            if ln.startswith("class ="):
                cls = read_value("class", ln).lower()
                if "intervaltier" in cls:
                    current_tier = {"name": "", "intervals": []}
                    intervals = []

            if current_tier is not None and ln.startswith("name ="):
                current_tier["name"] = read_value("name", ln)

            if current_tier is not None and ln.startswith("intervals ["):
                start = end = None
                label = ""

                j = i + 1
                while (
                    j < len(lines)
                    and lines[j] != ""
                    and not lines[j].startswith("intervals [")
                    and not lines[j].startswith("item [")
                ):
                    if lines[j].startswith("xmin ="):
                        start = float(lines[j].split("=", 1)[1].strip())
                    elif lines[j].startswith("xmax ="):
                        end = float(lines[j].split("=", 1)[1].strip())
                    elif lines[j].startswith("text ="):
                        label = read_value("text", lines[j])
                    j += 1

                if start is not None and end is not None:
                    intervals.append({"start": start, "end": end, "label": label})

                i = j - 1

            i += 1

        if current_tier is not None:
            if intervals is not None:
                current_tier["intervals"] = intervals
            tiers.append(current_tier)

        return {"tiers": tiers}