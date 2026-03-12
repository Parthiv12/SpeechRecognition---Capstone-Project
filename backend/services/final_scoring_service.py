# final scoring service file by Sarah
# Angelo updated to keep MFA/GOP pronunciation scoring while using transcript alignment
# to detect added / skipped / substituted words more reliably.

from __future__ import annotations

import json
import re
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException

from backend.db_connection.db import get_conn, release_conn


class FinalScoringService:
    MISPRONUNCIATION_GOP_DELTA = 20.0
    MISPRONUNCIATION_LOW_ATTEMPT_GOP = 75.0

    MISPRONUNCIATION_EXTREME_SHORT_RATIO = 0.35
    MISPRONUNCIATION_EXTREME_LONG_RATIO = 2.00

    TIMING_TOO_SHORT_RATIO = 0.15 #new ratios to prevent harsh judging of timing errors
    TIMING_TOO_LONG_RATIO = 3

    MIN_REF_DURATION = 1e-4

    def __init__(
        self,
        attempt_id: int,
        transcript_payload: Optional[Dict[str, Any]] = None,
        expected_passage_text: str = "",
        conn=None,
    ):
        self.attempt_id = attempt_id
        self.transcript_payload = transcript_payload or {}
        self.expected_passage_text = expected_passage_text or ""
        self.conn = conn

    def score_attempt(self) -> Dict[str, Any]:
        owns_connection = self.conn is None
        conn = self.conn if self.conn is not None else get_conn()

        try:
            payload = self._load_attempt_bundle(conn, self.attempt_id)

            reference_alignment = payload["reference_alignment"]
            reference_gop = payload["reference_gop"]
            attempt_alignment = payload["attempt_alignment"]
            attempt_gop = payload["attempt_gop"]

            reference_words = self._extract_word_intervals(reference_alignment)
            reference_phones = self._extract_phone_intervals(reference_alignment)
            attempt_words = self._extract_word_intervals(attempt_alignment)
            attempt_phones = self._extract_phone_intervals(attempt_alignment)

            reference_gop_scores = self._normalize_gop_scores(reference_gop)
            attempt_gop_scores = self._normalize_gop_scores(attempt_gop)

            reference_word_units = self._attach_phones_to_words(
                reference_words,
                reference_phones,
                reference_gop_scores,
            )
            attempt_word_units = self._attach_phones_to_words(
                attempt_words,
                attempt_phones,
                attempt_gop_scores,
            )

            transcript_words = self._normalize_transcript_words(
                self.transcript_payload.get("words") or []
            )

            if transcript_words:
                transcript_ops = self._align_word_sequences(
                    reference_word_units,
                    transcript_words,
                )
                word_results = self._score_words_with_transcript(
                    reference_word_units,
                    attempt_word_units,
                    transcript_words,
                    transcript_ops,
                )
            else:
                transcript_ops = []
                word_results = self._score_words(reference_word_units, attempt_word_units)

            summary = self._build_summary(
                attempt_id=self.attempt_id,
                reference_passage_id=payload["reference_passage_id"],
                reference_alignment_id=payload["reference_alignment_id"],
                reference_gop_id=payload["reference_gop_id"],
                attempt_alignment_id=payload["attempt_alignment_id"],
                attempt_gop_id=payload["attempt_gop_id"],
                word_results=word_results,
            )

            final_scoring_id = self._insert_final_scoring(conn, summary)
            self._insert_final_scoring_words(conn, final_scoring_id, word_results)
            self._update_attempt_score(conn, self.attempt_id, summary["overall_accuracy"])

            if owns_connection:
                conn.commit()

            return {
                "final_scoring_id": final_scoring_id,
                "attempt_id": self.attempt_id,
                "overall_accuracy": summary["overall_accuracy"],
                "total_words": summary["total_words"],
                "correct_words": summary["correct_words"],
                "mispronounced_words": summary["mispronounced_words"],
                "timing_words": summary["timing_words"],
                "skipped_words": summary["skipped_words"],
                "added_words": summary["added_words"],
                "recognized_text": (self.transcript_payload.get("text") or "").strip() or None,
                "content_check_used": bool(transcript_words),
                "words": word_results,
                "transcript_alignment": transcript_ops,
            }

        except HTTPException:
            if owns_connection:
                conn.rollback()
            raise
        except Exception as e:
            if owns_connection:
                conn.rollback()
            raise HTTPException(status_code=500, detail=f"Final scoring failed: {str(e)}")
        finally:
            if owns_connection:
                release_conn(conn)

    def _build_transcript_confirmed_result(
        self,
        ref_word: Dict[str, Any],
        hyp_word: Optional[Dict[str, Any]],
        word_index: int,
        att_word: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        return {
            "word_index": word_index,
            "word_text": ref_word["word"],
            "spoken_word_text": None if hyp_word is None else hyp_word["word"],
            "status": "correct",
            "error_flags": [],
            "timing_detail": None,
            "reference_start": ref_word.get("start"),
            "reference_end": ref_word.get("end"),
            "attempt_start": (
                hyp_word.get("start")
                if hyp_word is not None
                else (None if att_word is None else att_word.get("start"))
            ),
            "attempt_end": (
                hyp_word.get("end")
                if hyp_word is not None
                else (None if att_word is None else att_word.get("end"))
            ),
            "phoneme_results": [],
        }

    def _load_attempt_bundle(self, conn, attempt_id: int) -> Dict[str, Any]:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    a.id,
                    a.reference_passage_id,
                    ra.id AS reference_alignment_id,
                    ra.alignment_timestamps,
                    rg.id AS reference_gop_id,
                    rg.gop_scores_jsonb,
                    aa.id AS attempt_alignment_id,
                    aa.alignment_timestamps,
                    ag.id AS attempt_gop_id,
                    ag.gop_scores_jsonb
                FROM attempts a
                JOIN reference_alignment ra
                    ON ra.reference_passage_id = a.reference_passage_id
                JOIN reference_gop rg
                    ON rg.reference_passage_id = a.reference_passage_id
                JOIN attempt_alignment aa
                    ON aa.attempt_id = a.id
                JOIN attempt_gop ag
                    ON ag.attempt_id = a.id
                WHERE a.id = %s
                """,
                (attempt_id,),
            )
            row = cursor.fetchone()

        if not row:
            raise HTTPException(
                status_code=404,
                detail="Missing reference or attempt alignment/GOP data for final scoring.",
            )

        return {
            "attempt_id": row[0],
            "reference_passage_id": row[1],
            "reference_alignment_id": row[2],
            "reference_alignment": self._ensure_dict(row[3]),
            "reference_gop_id": row[4],
            "reference_gop": self._ensure_list(row[5]),
            "attempt_alignment_id": row[6],
            "attempt_alignment": self._ensure_dict(row[7]),
            "attempt_gop_id": row[8],
            "attempt_gop": self._ensure_list(row[9]),
        }

    def _ensure_dict(self, value: Any) -> Dict[str, Any]:
        if value is None:
            return {}
        if isinstance(value, dict):
            return value
        if isinstance(value, str):
            parsed = json.loads(value)
            if isinstance(parsed, dict):
                return parsed
        raise HTTPException(status_code=500, detail="Expected JSON object for alignment data.")

    def _ensure_list(self, value: Any) -> List[Dict[str, Any]]:
        if value is None:
            return []
        if isinstance(value, list):
            return value
        if isinstance(value, str):
            parsed = json.loads(value)
            if isinstance(parsed, list):
                return parsed
        raise HTTPException(status_code=500, detail="Expected JSON array for GOP data.")

    def _extract_word_intervals(self, alignment_json: Dict[str, Any]) -> List[Dict[str, Any]]:
        words_tier = next(
            (
                t
                for t in alignment_json.get("tiers", [])
                if (t.get("name") or "").strip().lower() in ("words", "word")
            ),
            None,
        )
        if not words_tier:
            return []
        
        skip_labels = {"<eps>", "<unk>", "sil", "sp", "spn", "nsn"}

        
        words: List[Dict[str, Any]] = []
        word_index = 0

        for item in words_tier.get("intervals", []):
            label = (item.get("label") or "").strip()
            if not label:
                continue
            
            if label.lower() in skip_labels:
                continue


            words.append(
                {
                    "word_index": word_index,
                    "word": label,
                    "label": label,
                    "start": float(item["start"]),
                    "end": float(item["end"]),
                }
            )
            word_index += 1

        return words

    def _extract_phone_intervals(self, alignment_json: Dict[str, Any]) -> List[Dict[str, Any]]:
        phones_tier = next(
            (
                t
                for t in alignment_json.get("tiers", [])
                if (t.get("name") or "").strip().lower() in ("phones", "phonemes")
            ),
            None,
        )
        if not phones_tier:
            return []

        phones: List[Dict[str, Any]] = []
        for item in phones_tier.get("intervals", []):
            label = (item.get("label") or "").strip()
            if not label:
                continue

            base = self._strip_stress(label).upper()
            if base in {"SIL", "SP", "SPN", "NSN"}:
                continue

            start = float(item["start"])
            end = float(item["end"])

            phones.append(
                {
                    "label": label,
                    "base_label": base,
                    "start": start,
                    "end": end,
                    "duration": max(0.0, end - start),
                }
            )

        return phones

    def _normalize_gop_scores(self, gop_scores: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        normalized: List[Dict[str, Any]] = []

        for idx, item in enumerate(gop_scores):
            phone = (item.get("phone") or "").strip()
            if not phone:
                continue

            start = float(item.get("start", 0.0))
            end = float(item.get("end", 0.0))
            duration = float(item.get("duration", max(0.0, end - start)))
            score = float(item.get("score", 0.0))

            normalized.append(
                {
                    "phone_index": int(item.get("phone_index", idx)),
                    "phone": phone,
                    "base_phone": self._strip_stress(phone).upper(),
                    "start": start,
                    "end": end,
                    "duration": duration,
                    "score": score,
                }
            )

        return normalized

    def _attach_phones_to_words(
        self,
        words: List[Dict[str, Any]],
        phones: List[Dict[str, Any]],
        gop_scores: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        scored_phones = self._merge_phone_intervals_with_gop(phones, gop_scores)

        results: List[Dict[str, Any]] = []
        phone_cursor = 0

        for word in words:
            word_start = word["start"]
            word_end = word["end"]
            attached: List[Dict[str, Any]] = []

            while phone_cursor < len(scored_phones):
                ph = scored_phones[phone_cursor]

                if ph["end"] <= word_start:
                    phone_cursor += 1
                    continue

                if ph["start"] >= word_end:
                    break

                overlap = min(ph["end"], word_end) - max(ph["start"], word_start)
                if overlap > 0:
                    attached.append(ph)
                    phone_cursor += 1
                else:
                    break

            results.append(
                {
                    "word_index": word["word_index"],
                    "word": word["label"],
                    "normalized_word": self._normalize_token(word["label"]),
                    "start": word_start,
                    "end": word_end,
                    "duration": max(0.0, word_end - word_start),
                    "phones": attached,
                }
            )

        return results

    def _merge_phone_intervals_with_gop(
        self,
        phones: List[Dict[str, Any]],
        gop_scores: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        merged: List[Dict[str, Any]] = []
        gop_cursor = 0

        for ph in phones:
            matched_gop = None

            while gop_cursor < len(gop_scores):
                g = gop_scores[gop_cursor]

                if self._time_close(ph["start"], g["start"]) and self._time_close(ph["end"], g["end"]):
                    matched_gop = g
                    gop_cursor += 1
                    break

                if ph["base_label"] == g["base_phone"]:
                    matched_gop = g
                    gop_cursor += 1
                    break

                gop_cursor += 1

            merged.append(
                {
                    "label": ph["label"],
                    "base_label": ph["base_label"],
                    "start": ph["start"],
                    "end": ph["end"],
                    "duration": ph["duration"],
                    "gop_score": None if matched_gop is None else matched_gop["score"],
                    "phone_index": None if matched_gop is None else matched_gop["phone_index"],
                }
            )

        return merged

    def _time_close(self, a: float, b: float, eps: float = 0.02) -> bool:
        return abs(a - b) <= eps

    def _score_words(
        self,
        reference_words: List[Dict[str, Any]],
        attempt_words: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        results: List[Dict[str, Any]] = []
        max_len = max(len(reference_words), len(attempt_words))

        for idx in range(max_len):
            ref_word = reference_words[idx] if idx < len(reference_words) else None
            att_word = attempt_words[idx] if idx < len(attempt_words) else None

            if ref_word is None and att_word is not None:
                results.append(self._build_added_word_result(att_word, idx))
                continue

            if ref_word is not None and att_word is None:
                results.append(self._build_skipped_word_result(ref_word, idx))
                continue

            assert ref_word is not None and att_word is not None
            results.append(self._score_single_word(ref_word, att_word, idx))

        return self._reindex_word_results(results)

    def _score_words_with_transcript(
        self,
        reference_words: List[Dict[str, Any]],
        attempt_words: List[Dict[str, Any]],
        transcript_words: List[Dict[str, Any]],
        transcript_ops: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        results: List[Dict[str, Any]] = []

        for op in transcript_ops:
            kind = op["type"]
            ref_idx = op.get("ref_index")
            hyp_idx = op.get("hyp_index")

            ref_word = (
                reference_words[ref_idx]
                if ref_idx is not None and ref_idx < len(reference_words)
                else None
            )
            att_word = (
                attempt_words[ref_idx]
                if ref_idx is not None and ref_idx < len(attempt_words)
                else None
            )
            hyp_word = (
                transcript_words[hyp_idx]
                if hyp_idx is not None and hyp_idx < len(transcript_words)
                else None
            )

            if kind == "insert" and hyp_word is not None:
                results.append(self._build_added_word_result(hyp_word, len(results)))
                continue

            if kind == "delete" and ref_word is not None:
                results.append(self._build_skipped_word_result(ref_word, len(results)))
                continue

            if kind == "replace" and ref_word is not None:
                base = self._score_single_word(ref_word, att_word or ref_word, len(results))
                errors = list(base.get("error_flags") or [])

                if "word_mismatch" not in errors:
                    errors.append("word_mismatch")
                if "mispronounced" not in errors:
                    errors.append("mispronounced")

                base["status"] = "mispronounced"
                base["error_flags"] = errors
                base["spoken_word_text"] = None if hyp_word is None else hyp_word["word"]

                if hyp_word is not None:
                    base["attempt_start"] = hyp_word.get("start")
                    base["attempt_end"] = hyp_word.get("end")

                results.append(base)
                continue

            if kind == "equal" and ref_word is not None:
                base = self._score_single_word(ref_word, att_word or ref_word, len(results))
                if hyp_word is not None:
                    base["spoken_word_text"] = hyp_word["word"]
                    base["attempt_start"] = hyp_word.get("start", base.get("attempt_start"))
                    base["attempt_end"] = hyp_word.get("end", base.get("attempt_end"))
                results.append(base)
                continue    
            #replaced with ^^^ to allow for timing errors to show again
            #    results.append(
            #        self._build_transcript_confirmed_result(
            #            ref_word=ref_word,
            #            hyp_word=hyp_word,
            #            word_index=len(results),
            #            att_word=att_word,
            #        )
            #    )
            #    continue

            if ref_word is not None:
                results.append(self._score_single_word(ref_word, att_word or ref_word, len(results)))

        return self._reindex_word_results(results)

    def _score_single_word(
        self,
        ref_word: Dict[str, Any],
        att_word: Dict[str, Any],
        word_index: int,
    ) -> Dict[str, Any]:
        ref_phones = ref_word.get("phones", [])
        att_phones = att_word.get("phones", [])

        errors: List[str] = []
        phoneme_results: List[Dict[str, Any]] = []

        max_len = max(len(ref_phones), len(att_phones))

        if len(ref_phones) == 0 and len(att_phones) == 0:
            return self._build_word_result(
                word=ref_word["word"],
                word_index=word_index,
                status="correct",
                errors=[],
                timing_detail=None,
                ref_word=ref_word,
                att_word=att_word,
                phoneme_results=[],
            )

        if len(ref_phones) == 0 and len(att_phones) > 0:
            return self._build_added_word_result(att_word, word_index)

        if len(ref_phones) > 0 and len(att_phones) == 0:
            return self._build_skipped_word_result(ref_word, word_index)

        for i in range(max_len):
            ref_phone = ref_phones[i] if i < len(ref_phones) else None
            att_phone = att_phones[i] if i < len(att_phones) else None

            phone_result = self._score_phone_pair(ref_phone, att_phone)
            phoneme_results.append(phone_result)

            for err in phone_result["errors"]:
                if err not in errors:
                    errors.append(err)

        timing_detail = None
        if "timing_too_long" in errors:
            timing_detail = "too_long"
        elif "timing_too_short" in errors:
            timing_detail = "too_short"

        status = self._resolve_word_status(errors)

        return self._build_word_result(
            word=ref_word["word"],
            word_index=word_index,
            status=status,
            errors=errors,
            timing_detail=timing_detail,
            ref_word=ref_word,
            att_word=att_word,
            phoneme_results=phoneme_results,
        )

    def _score_phone_pair(
        self,
        ref_phone: Optional[Dict[str, Any]],
        att_phone: Optional[Dict[str, Any]],
    ) -> Dict[str, Any]:
        errors: List[str] = []

        if ref_phone is None and att_phone is not None:
            errors.append("added")
            return {
                "reference_phone": None,
                "attempt_phone": att_phone["label"],
                "errors": errors,
            }

        if ref_phone is not None and att_phone is None:
            errors.append("skipped")
            return {
                "reference_phone": ref_phone["label"],
                "attempt_phone": None,
                "errors": errors,
            }

        assert ref_phone is not None and att_phone is not None

        ref_label = ref_phone["base_label"]
        att_label = att_phone["base_label"]

        ref_gop = float(ref_phone["gop_score"] or 0.0)
        att_gop = float(att_phone["gop_score"] or 0.0)

        ref_duration = max(self.MIN_REF_DURATION, float(ref_phone["duration"]))
        att_duration = max(0.0, float(att_phone["duration"]))
        duration_ratio = att_duration / ref_duration

        phoneme_mismatch = ref_label != att_label
        gop_deviation = abs(ref_gop - att_gop)
        strong_gop_issue = (
            att_gop < self.MISPRONUNCIATION_LOW_ATTEMPT_GOP
            or gop_deviation >= self.MISPRONUNCIATION_GOP_DELTA
        )

        extreme_duration = (
            duration_ratio <= self.MISPRONUNCIATION_EXTREME_SHORT_RATIO
            or duration_ratio >= self.MISPRONUNCIATION_EXTREME_LONG_RATIO
        )

        timing_too_short = duration_ratio < self.TIMING_TOO_SHORT_RATIO
        timing_too_long = duration_ratio > self.TIMING_TOO_LONG_RATIO

        mispronounced = False
        if phoneme_mismatch:
            mispronounced = True
        elif strong_gop_issue:
            mispronounced = True
        elif extreme_duration and gop_deviation >= (self.MISPRONUNCIATION_GOP_DELTA - 5):
            mispronounced = True

        if mispronounced:
            errors.append("mispronounced")
            if timing_too_short:
                errors.append("timing_too_short")
            elif timing_too_long:
                errors.append("timing_too_long")
        else:
            if timing_too_short:
                errors.append("timing_too_short")
            elif timing_too_long:
                errors.append("timing_too_long")

        return {
            "reference_phone": ref_phone["label"],
            "attempt_phone": att_phone["label"],
            "reference_gop": ref_gop,
            "attempt_gop": att_gop,
            "reference_duration": ref_duration,
            "attempt_duration": att_duration,
            "duration_ratio": round(duration_ratio, 4),
            "errors": errors,
        }

    def _resolve_word_status(self, errors: List[str]) -> str:
        if "skipped" in errors:
            return "skipped"
        if "added" in errors:
            return "added"
        if "mispronounced" in errors:
            return "mispronounced"
        if "timing_too_long" in errors or "timing_too_short" in errors:
            return "timing"
        return "correct"

    def _build_word_result(
        self,
        word: str,
        word_index: int,
        status: str,
        errors: List[str],
        timing_detail: Optional[str],
        ref_word: Optional[Dict[str, Any]],
        att_word: Optional[Dict[str, Any]],
        phoneme_results: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        return {
            "word_index": word_index,
            "word_text": word,
            "status": status,
            "error_flags": errors,
            "timing_detail": timing_detail,
            "reference_start": None if ref_word is None else ref_word["start"],
            "reference_end": None if ref_word is None else ref_word["end"],
            "attempt_start": None if att_word is None else att_word.get("start"),
            "attempt_end": None if att_word is None else att_word.get("end"),
            "phoneme_results": phoneme_results,
        }

    def _build_skipped_word_result(self, ref_word: Dict[str, Any], word_index: int) -> Dict[str, Any]:
        return self._build_word_result(
            word=ref_word["word"],
            word_index=word_index,
            status="skipped",
            errors=["skipped"],
            timing_detail=None,
            ref_word=ref_word,
            att_word=None,
            phoneme_results=[],
        )

    def _build_added_word_result(self, att_word: Dict[str, Any], word_index: int) -> Dict[str, Any]:
        return {
            "word_index": word_index,
            "word_text": att_word["word"],
            "spoken_word_text": att_word["word"],
            "status": "added",
            "error_flags": ["added"],
            "timing_detail": None,
            "reference_start": None,
            "reference_end": None,
            "attempt_start": att_word.get("start"),
            "attempt_end": att_word.get("end"),
            "phoneme_results": [],
        }

    def _build_summary(
        self,
        attempt_id: int,
        reference_passage_id: int,
        reference_alignment_id: int,
        reference_gop_id: int,
        attempt_alignment_id: int,
        attempt_gop_id: int,
        word_results: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        total_words = sum(1 for w in word_results if w["status"] != "added")
        correct_words = sum(1 for w in word_results if w["status"] == "correct")
        mispronounced_words = sum(1 for w in word_results if w["status"] == "mispronounced")
        timing_words = sum(1 for w in word_results if w["status"] == "timing")
        skipped_words = sum(1 for w in word_results if w["status"] == "skipped")
        added_words = sum(1 for w in word_results if w["status"] == "added")

        overall_accuracy = 0.0
        if total_words > 0:
            overall_accuracy = round((correct_words / total_words) * 100.0, 2)

        return {
            "attempt_id": attempt_id,
            "reference_passage_id": reference_passage_id,
            "reference_alignment_id": reference_alignment_id,
            "reference_gop_id": reference_gop_id,
            "attempt_alignment_id": attempt_alignment_id,
            "attempt_gop_id": attempt_gop_id,
            "overall_accuracy": overall_accuracy,
            "total_words": total_words,
            "correct_words": correct_words,
            "mispronounced_words": mispronounced_words,
            "timing_words": timing_words,
            "skipped_words": skipped_words,
            "added_words": added_words,
        }

    def _insert_final_scoring(self, conn, summary: Dict[str, Any]) -> int:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO final_scoring
                (
                    attempt_id,
                    reference_passage_id,
                    reference_alignment_id,
                    reference_gop_id,
                    attempt_alignment_id,
                    attempt_gop_id,
                    overall_accuracy,
                    total_words,
                    correct_words,
                    mispronounced_words,
                    timing_words,
                    skipped_words,
                    added_words
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING id;
                """,
                (
                    summary["attempt_id"],
                    summary["reference_passage_id"],
                    summary["reference_alignment_id"],
                    summary["reference_gop_id"],
                    summary["attempt_alignment_id"],
                    summary["attempt_gop_id"],
                    summary["overall_accuracy"],
                    summary["total_words"],
                    summary["correct_words"],
                    summary["mispronounced_words"],
                    summary["timing_words"],
                    summary["skipped_words"],
                    summary["added_words"],
                ),
            )
            return cursor.fetchone()[0]

    def _insert_final_scoring_words(self, conn, final_scoring_id: int, word_results: List[Dict[str, Any]]) -> None:
        with conn.cursor() as cursor:
            for word in word_results:
                cursor.execute(
                    """
                    INSERT INTO final_scoring_words
                    (
                        final_scoring_id,
                        word_index,
                        word_text,
                        status,
                        error_flags,
                        timing_detail,
                        reference_start,
                        reference_end,
                        attempt_start,
                        attempt_end
                    )
                    VALUES (%s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s, %s)
                    """,
                    (
                        final_scoring_id,
                        word["word_index"],
                        word["word_text"],
                        word["status"],
                        json.dumps(word["error_flags"]),
                        word["timing_detail"],
                        word["reference_start"],
                        word["reference_end"],
                        word["attempt_start"],
                        word["attempt_end"],
                    ),
                )

    def _update_attempt_score(self, conn, attempt_id: int, score: float) -> None:
        with conn.cursor() as cursor:
            cursor.execute(
                """
                UPDATE attempts
                SET score = %s,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = %s
                """,
                (round(score), attempt_id),
            )

    def _normalize_transcript_words(self, words: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        normalized: List[Dict[str, Any]] = []
        for idx, item in enumerate(words):
            word = (item.get("word") or "").strip()
            if not word:
                continue
            normalized.append(
                {
                    "word_index": idx,
                    "word": word,
                    "normalized_word": self._normalize_token(word),
                    "start": float(item.get("start", 0.0)),
                    "end": float(item.get("end", 0.0)),
                    "confidence": float(item.get("confidence", 0.0)),
                }
            )
        return normalized

    def _align_word_sequences(
        self,
        reference_words: List[Dict[str, Any]],
        transcript_words: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        n = len(reference_words)
        m = len(transcript_words)

        dp = [[0] * (m + 1) for _ in range(n + 1)]
        back: List[List[Optional[Tuple[str, Optional[int], Optional[int]]]]] = [
            [None] * (m + 1) for _ in range(n + 1)
        ]

        for i in range(1, n + 1):
            dp[i][0] = i
            back[i][0] = ("delete", i - 1, None)
        for j in range(1, m + 1):
            dp[0][j] = j
            back[0][j] = ("insert", None, j - 1)

        for i in range(1, n + 1):
            ref_norm = reference_words[i - 1].get("normalized_word") or ""
            for j in range(1, m + 1):
                hyp_norm = transcript_words[j - 1].get("normalized_word") or ""
                same = ref_norm == hyp_norm and ref_norm != ""

                diag_cost = dp[i - 1][j - 1] + (0 if same else 1)
                del_cost = dp[i - 1][j] + 1
                ins_cost = dp[i][j - 1] + 1

                best_cost = diag_cost
                best_move: Tuple[str, Optional[int], Optional[int]] = (
                    "equal" if same else "replace",
                    i - 1,
                    j - 1,
                )

                if del_cost < best_cost:
                    best_cost = del_cost
                    best_move = ("delete", i - 1, None)
                if ins_cost < best_cost:
                    best_cost = ins_cost
                    best_move = ("insert", None, j - 1)

                dp[i][j] = best_cost
                back[i][j] = best_move

        ops: List[Dict[str, Any]] = []
        i, j = n, m
        while i > 0 or j > 0:
            move = back[i][j]
            if move is None:
                break

            kind, ref_idx, hyp_idx = move
            ops.append(
                {
                    "type": kind,
                    "ref_index": ref_idx,
                    "hyp_index": hyp_idx,
                    "reference_word": None if ref_idx is None else reference_words[ref_idx]["word"],
                    "spoken_word": None if hyp_idx is None else transcript_words[hyp_idx]["word"],
                }
            )

            if kind in ("equal", "replace"):
                i -= 1
                j -= 1
            elif kind == "delete":
                i -= 1
            else:
                j -= 1

        ops.reverse()
        return ops

    def _reindex_word_results(self, results: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        for idx, item in enumerate(results):
            item["word_index"] = idx
        return results

    def _normalize_token(self, value: str) -> str:
        token = (value or "").strip().lower().replace("’", "'")
        token = re.sub(r"[^\w']+", "", token, flags=re.UNICODE)
        return token

    def _strip_stress(self, phone_label: str) -> str:
        return re.sub(r"[012]$", "", phone_label or "")