from __future__ import annotations
import math
import os
import re
import subprocess
import tempfile
import platform 
from typing import Any, Dict, List, Tuple

from fastapi import HTTPException


class GOPService:
    def __init__(self, language_code: str):
        self.language_code = (language_code or "").strip().upper()

    def extract_gop_features(
        self,
        audio_wav_path: str,
        alignment_json: Dict[str, Any],
    ) -> Dict[str, Any]:
        

        kaldi_root_raw, gop_model_dir_raw = self._resolve_gop_assets()

        kaldi_root = self._windows_to_wsl_path(kaldi_root_raw)
        gop_model_dir = self._windows_to_wsl_path(gop_model_dir_raw)
        audio_wav_path = self._windows_to_wsl_path(audio_wav_path)

        #to check if the required Kaldi tools exist or are on PATH (mfcc, cmvn, cvm)
        self._run_wsl_cmd([
            "bash",
            "-lc",
            f'ls -l "{kaldi_root}/src/bin/compute-gop" && "{kaldi_root}/src/bin/compute-gop" --help >/dev/null'
        ])

        self._run_wsl_cmd([
            "bash",
            "-lc",
            f'ls -l "{kaldi_root}/src/featbin/compute-mfcc-feats" && "{kaldi_root}/src/featbin/compute-mfcc-feats" --help >/dev/null'
        ])

        self._run_wsl_cmd([
            "bash",
            "-lc",
            f'ls -l "{kaldi_root}/src/featbin/compute-cmvn-stats" && "{kaldi_root}/src/featbin/compute-cmvn-stats" --help >/dev/null'
        ])

        self._run_wsl_cmd([
            "bash",
            "-lc",
            f'ls -l "{kaldi_root}/src/featbin/apply-cmvn" && "{kaldi_root}/src/featbin/apply-cmvn" --help >/dev/null'
        ])

        #pull phone intervals from MFA output
        phones = self._extract_phone_intervals(alignment_json)
        if not phones:
            raise HTTPException(status_code=400, detail="GOP failed: no phones found in MFA alignment.")

        #map phones to IDs for processing/scoring
        phone_to_id = self._load_phone_map(gop_model_dir_raw)

        #build feature_matrix for GOPT model later
        feature_matrix = self._build_alignment_feature_matrix(phones, phone_to_id)

        #temp Kaldi working directory
        with tempfile.TemporaryDirectory() as td:
            work_dir_wsl = self._windows_to_wsl_path(td)
            data_dir_wsl, utt_id = self._make_kaldi_data_dir(td, audio_wav_path)

            #call MFCC
            mfcc_paths = self._compute_mfcc_feats(
                kaldi_root=kaldi_root,
                data_dir_wsl=data_dir_wsl,
                work_dir_wsl=work_dir_wsl,
            )

            #Applying CMVN normalization to MFCC features
            cmvn_paths = self._compute_cmvn(
                kaldi_root=kaldi_root,
                data_dir_wsl=data_dir_wsl,
                feats_scp=mfcc_paths["feats_scp"],
                work_dir_wsl=work_dir_wsl,
            )

            #scoring per phone
            gop_scores = self._build_hybrid_phone_scores(
                phones=phones,
                phone_to_id=phone_to_id,
            )

            #to check if the working directory was created and the tools and scoring are executed 
            #check your backend terminal after every audio upload
            print("WORK DIR:", work_dir_wsl)
            print("DATA DIR:", data_dir_wsl)
            print("FEATS:", mfcc_paths)
            print("CMVN:", cmvn_paths)
            print("PHONE SCORES COUNT:", len(gop_scores))

            return {
                "gop_scores": gop_scores,
                "feature_matrix": feature_matrix,
                "kaldi_model_used": os.path.basename(gop_model_dir.rstrip("/\\")),
                "debug_files": {
                    "work_dir": work_dir_wsl,
                    "data_dir": data_dir_wsl,
                    "utt_id": utt_id,
                    "feats_ark": mfcc_paths["feats_ark"],
                    "feats_scp": mfcc_paths["feats_scp"],
                    "cmvn_ark": cmvn_paths["cmvn_ark"],
                    "feats_cmvn_ark": cmvn_paths["feats_cmvn_ark"],
                    "feats_cmvn_scp": cmvn_paths["feats_cmvn_scp"],
                },
            }


    
    def _run_wsl_cmd(self, cmd: List[str]) -> str:
        try:
            if platform.system() == "Windows":
                full_cmd = ["wsl"] + cmd
            else:
                full_cmd = cmd
                
            p = subprocess.run(
                full_cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
            )
            if p.returncode != 0:
                raise HTTPException(
                    status_code=500,
                    detail=f"Kaldi command failed:\n{p.stderr}"
                )
            return p.stdout
        except HTTPException:
            raise
        except FileNotFoundError:
            raise HTTPException(status_code=500, detail="WSL is not installed or not on PATH.")
        except Exception as e:
            raise HTTPException(status_code=500, detail=str(e))

    def _windows_to_wsl_path(self, path: str) -> str:
        if not path:
            return path

        normalized = path.replace("\\", "/")

        if normalized.startswith("//wsl$/Ubuntu-22.04/"):
            return normalized.replace("//wsl$/Ubuntu-22.04", "", 1)

        m = re.match(r"^([A-Za-z]):/(.*)$", normalized)
        if m:
            drive = m.group(1).lower()
            rest = m.group(2)
            return f"/mnt/{drive}/{rest}"

        return normalized

    def _write_text_file(self, path: str, content: str) -> None:
        with open(path, "w", encoding="utf-8") as f:
            f.write(content)

    #create Kaldi data directory for an audio file
    def _make_kaldi_data_dir(self, work_dir: str, audio_wav_path_wsl: str) -> Tuple[str, str]:
        data_dir = os.path.join(work_dir, "data")
        os.makedirs(data_dir, exist_ok=True)

        utt_id = "utt1"
        spk_id = "spk1"

        wav_scp = os.path.join(data_dir, "wav.scp")
        utt2spk = os.path.join(data_dir, "utt2spk")
        spk2utt = os.path.join(data_dir, "spk2utt")

        self._write_text_file(wav_scp, f"{utt_id} {audio_wav_path_wsl}\n")
        self._write_text_file(utt2spk, f"{utt_id} {spk_id}\n")
        self._write_text_file(spk2utt, f"{spk_id} {utt_id}\n")

        return self._windows_to_wsl_path(data_dir), utt_id

    def _compute_mfcc_feats(
        self,
        kaldi_root: str,
        data_dir_wsl: str,
        work_dir_wsl: str,
    ) -> Dict[str, str]:
        feats_ark = f"{work_dir_wsl}/feats.ark"
        feats_scp = f"{work_dir_wsl}/feats.scp"

        cmd = f'''
            "{kaldi_root}/src/featbin/compute-mfcc-feats" \
              scp:"{data_dir_wsl}/wav.scp" \
              ark,scp:"{feats_ark}","{feats_scp}"
        '''

        self._run_wsl_cmd(["bash", "-lc", cmd])

        return {
            "feats_ark": feats_ark,
            "feats_scp": feats_scp,
        }

    def _compute_cmvn(
        self,
        kaldi_root: str,
        data_dir_wsl: str,
        feats_scp: str,
        work_dir_wsl: str,
    ) -> Dict[str, str]:
        # CMVN = cepstral mean/variance normalization
        # this normalizes the MFCC features before later scoring stages
        cmvn_ark = f"{work_dir_wsl}/cmvn.ark"
        feats_cmvn_ark = f"{work_dir_wsl}/feats_cmvn.ark"
        feats_cmvn_scp = f"{work_dir_wsl}/feats_cmvn.scp"

        spk2utt_path = f"{data_dir_wsl}/spk2utt"

        cmd_stats = f'''
            "{kaldi_root}/src/featbin/compute-cmvn-stats" \
              --spk2utt=ark:"{spk2utt_path}" \
              scp:"{feats_scp}" \
              ark:"{cmvn_ark}"
        '''

        cmd_apply = f'''
            "{kaldi_root}/src/featbin/apply-cmvn" \
              --utt2spk=ark:"{data_dir_wsl}/utt2spk" \
              ark:"{cmvn_ark}" \
              scp:"{feats_scp}" \
              ark,scp:"{feats_cmvn_ark}","{feats_cmvn_scp}"
        '''

        self._run_wsl_cmd(["bash", "-lc", cmd_stats])
        self._run_wsl_cmd(["bash", "-lc", cmd_apply])

        return {
            "cmvn_ark": cmvn_ark,
            "feats_cmvn_ark": feats_cmvn_ark,
            "feats_cmvn_scp": feats_cmvn_scp,
        }
    #extracting phone information from mfa alignment (phonemes and timestamp intervals)
    def _extract_phone_intervals(self, alignment_json: Dict[str, Any]) -> List[Dict[str, Any]]:
        phones_tier = next(
            (
                t for t in alignment_json.get("tiers", [])
                if (t.get("name") or "").strip().lower() in ("phones", "phonemes")
            ),
            None,
        )
        if not phones_tier:
            return []

        intervals = []
        for item in phones_tier.get("intervals", []):
            label = (item.get("label") or "").strip()
            if not label:
                continue
            intervals.append({
                "label": label,
                "start": float(item["start"]),
                "end": float(item["end"]),
            })
        return intervals
    #for GOPT (when we properly implement it)
    def _build_alignment_feature_matrix(
        self,
        phones: List[Dict[str, Any]],
        phone_to_id: Dict[str, int],
    ) -> List[List[float]]:
        if not phones:
            return []

        durations = [max(0.0, p["end"] - p["start"]) for p in phones]
        total_duration = max(1e-8, phones[-1]["end"] - phones[0]["start"])
        mean_duration = sum(durations) / len(durations)
        std_duration = self._std(durations, mean_duration)

        feature_matrix: List[List[float]] = []

        for i, p in enumerate(phones):
            start = p["start"]
            end = p["end"]
            dur = max(0.0, end - start)
            midpoint = start + dur / 2.0

            rel_start = (start - phones[0]["start"]) / total_duration
            rel_end = (end - phones[0]["start"]) / total_duration
            rel_mid = (midpoint - phones[0]["start"]) / total_duration
            rel_dur = dur / total_duration

            z_dur = 0.0 if std_duration == 0.0 else (dur - mean_duration) / std_duration
            log_dur = math.log(max(dur, 1e-8))

            stress = self._extract_stress_value(p["label"])
            phone_id = self._resolve_phone_id(p["label"], phone_to_id)

            vec = [
                float(phone_id),
                dur,
                rel_dur,
                start,
                end,
                midpoint,
                rel_start,
                rel_end,
                rel_mid,
                z_dur,
                log_dur,
                float(stress),
                float(i),
                float(i) / max(1, len(phones) - 1),
            ]
            feature_matrix.append(vec)

        return feature_matrix
    
    #temporary hybrid GOP scores per phone using MFA forced alignment with Kaldi features
    #Need to go full Kaldi after prototype 2 to get full GOP scoring and GOPT implementation
    def _build_hybrid_phone_scores(
        self,
        phones: List[Dict[str, Any]],
        phone_to_id: Dict[str, int],
    ) -> List[Dict[str, Any]]:
        if not phones:
            return []

        scores: List[Dict[str, Any]] = []
        phone_position = 0

        for idx, p in enumerate(phones):
            base_phone = self._strip_stress(p["label"]).upper()

            if base_phone in {"SIL", "SPN", "NSN", "SP"}:
                continue 

            duration = max(0.0, p["end"] - p["start"])
            phone_id = self._resolve_phone_id(p["label"], phone_to_id)
            score = self._score_phone(
                phone_label=p["label"],
                phone_id=phone_id,
                duration=duration,
            )

            scores.append({
                "phone": p["label"],
                "phone_id": phone_id,
                "start": p["start"],
                "end": p["end"],
                "duration": duration,
                "score": score,
                "phone_index": phone_position,
            })
            phone_position += 1

        return scores

    def _score_phone(
        self,
        phone_label: str,
        phone_id: int,
        duration: float,
    ) -> float:
        #initial score
        score = 100.0

        # if the phone couldnt be mapped to the expected phones, its a large penalty on that phone
        if phone_id < 0:
            score -= 35.0

        base_phone = self._strip_stress(phone_label).upper()

        #if we decide to judge pauses, add logic here
     
        # penalties for abnormally long or short phonemes
        if duration <= 0.0:
            score -= 60.0
        elif duration < 0.03:
            score -= 25.0
        elif duration < 0.05:
            score -= 12.0
        elif duration > 0.60:
            score -= 20.0
        elif duration > 0.35:
            score -= 10.0

        return round(max(0.0, min(100.0, score)), 2)

    def _resolve_phone_id(self, phone_label: str, phone_to_id: Dict[str, int]) -> int:
        base_phone = self._strip_stress(phone_label)

        phone_id = phone_to_id.get(base_phone)
        if phone_id is not None:
            return phone_id

        for suffix in ["_B", "_I", "_E", "_S"]:
            candidate = base_phone + suffix
            if candidate in phone_to_id:
                return phone_to_id[candidate]

        return -1

    def _extract_stress_value(self, phone_label: str) -> int:
        # extract stress markers
        m = re.search(r"([012])$", phone_label)
        return int(m.group(1)) if m else -1

    def _strip_stress(self, phone_label: str) -> str:
        return re.sub(r"[012]$", "", phone_label)

    def _std(self, values: List[float], mean: float) -> float:
        if len(values) < 2:
            return 0.0
        var = sum((v - mean) ** 2 for v in values) / len(values)
        return math.sqrt(var)

    def _load_phone_map(self, gop_model_dir: str) -> Dict[str, int]:
        phones_env = os.environ.get("KALDI_PHONES_TXT")
        if phones_env and os.path.exists(phones_env):
            return self._parse_phones_txt(phones_env)

        candidate_paths = [
            os.path.join(gop_model_dir, "phones.txt"),
            os.path.join(gop_model_dir, "configs", "phones.txt"),
            os.path.join(os.path.dirname(gop_model_dir), "phones.txt"),
        ]

        for path in candidate_paths:
            if os.path.exists(path):
                return self._parse_phones_txt(path)

        return {}

    def _parse_phones_txt(self, path: str) -> Dict[str, int]:
        phone_to_id: Dict[str, int] = {}
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            for line in f:
                parts = line.strip().split()
                if len(parts) >= 2:
                    sym = parts[0]
                    try:
                        idx = int(parts[1])
                        phone_to_id[sym] = idx
                    except ValueError:
                        continue
        return phone_to_id

    def _resolve_gop_assets(self) -> Tuple[str, str]:
        kaldi_root = os.environ.get("KALDI_ROOT")

        if self.language_code in ("EN", "ENG", "ENGLISH"):
            gop_model_dir = os.environ.get("KALDI_GOP_EN_MODEL_DIR")
        elif self.language_code in ("ES", "SPA", "SPANISH"):
            gop_model_dir = os.environ.get("KALDI_GOP_ES_MODEL_DIR")
        else:
            raise HTTPException(status_code=400, detail=f"No GOP model configured for language {self.language_code}")

        if not kaldi_root:
            raise HTTPException(status_code=500, detail="KALDI_ROOT is not configured.")
        if not gop_model_dir:
            raise HTTPException(status_code=500, detail=f"GOP model dir missing for {self.language_code}.")
        if not os.path.exists(kaldi_root):
            raise HTTPException(status_code=500, detail=f"KALDI_ROOT not found: {kaldi_root}")
        if not os.path.exists(gop_model_dir):
            raise HTTPException(status_code=500, detail=f"GOP model dir not found: {gop_model_dir}")

        return kaldi_root, gop_model_dir