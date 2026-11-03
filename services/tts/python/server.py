"""
QuantumMint Extended TTS microservice (Flask).

Formula-aware parser + LaTeX-to-speech rules + Redis-cached audio fragments
+ visual sync cue generation for FormulaPane.
"""

from __future__ import annotations

import hashlib
import logging
import os
import re
import time

from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

from fragment_cache import FragmentCache
from formula_narrator import FormulaNarrator
from ssml_gen import SSMLGenerator
from stem_parser import STEMParser

app = Flask(__name__)

frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173")
frontend_origin = frontend_url if frontend_url.startswith("http") else f"http://{frontend_url}"
CORS(app, origins=[frontend_origin], methods=["POST", "GET"], allow_headers=["Content-Type"])

limiter = Limiter(
    app=app,
    key_func=get_remote_address,
    default_limits=["60 per 15 minutes"],
    storage_uri="memory://",
)

parser = STEMParser()
ssml_gen = SSMLGenerator()
narrator = FormulaNarrator()
frag_cache = FragmentCache()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("tts-flask")


def enrich_segments(segments):
    """Attach spoken forms + complexity for each STEM segment."""
    for seg in segments:
        stype = seg.get("type")
        if stype in ("math", "chemistry", "physics"):
            seg["spoken"] = narrator.narrate(seg.get("content", ""), formula_type=stype)
            seg["complexity"] = seg.get("complexity") or narrator.estimate_complexity(
                seg.get("content", "")
            )
    return segments


def calculate_complexity(segments) -> float:
    if not segments or not isinstance(segments, list):
        return 0.0
    score = 0.0
    for seg in segments:
        if not isinstance(seg, dict):
            continue
        score += float(seg.get("complexity") or 0.0)
        t = seg.get("type")
        if t in ("math", "physics"):
            score += 2.0
        elif t == "chemistry":
            score += 1.5
        elif t == "step":
            score += 1.0
    return min(score, 10.0)


def get_cache_key(text, voice_id, speed):
    return hashlib.sha256(f"{text}:{voice_id}:{speed}".encode()).hexdigest()


@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "service": "quantummint-tts",
        "redis": frag_cache.available,
    })


@app.route("/process", methods=["POST"])
@limiter.limit("30 per minute")
def process_text():
    try:
        data = request.get_json(force=True, silent=True) or {}
        text = (data.get("text") or "").strip()
        voice_map = data.get("voice_map") or {}

        if not text:
            return jsonify({"error": "No text provided"}), 400
        if len(text) > 10000:
            return jsonify({"error": "Text too long (max 10000 chars)"}), 400

        segments = enrich_segments(parser.segment_text(text))
        complexity = calculate_complexity(segments)
        ssml = ssml_gen.generate_ssml(segments, voice_map=voice_map, complexity=complexity)
        cues = parser.build_visual_sync_cues(segments)

        return jsonify({
            "segments": segments,
            "complexity": complexity,
            "ssml": ssml,
            "cues": cues,
            "visualSync": True,
        })
    except Exception as exc:
        logger.error("Error processing text: %s", exc)
        return jsonify({"error": "Internal server error"}), 500


@app.route("/process/multi", methods=["POST"])
@limiter.limit("30 per minute")
def process_multi():
    try:
        data = request.get_json(force=True, silent=True) or {}
        text = (data.get("text") or "").strip()
        voice_map = data.get("voice_map") or {}

        if not text:
            return jsonify({"error": "No text provided"}), 400

        segments = enrich_segments(parser.segment_text(text))
        complexity = calculate_complexity(segments)
        ssml = ssml_gen.generate_ssml(segments, voice_map=voice_map, complexity=complexity)
        cues = parser.build_visual_sync_cues(segments)

        return jsonify({
            "segments": segments,
            "complexity": complexity,
            "ssml": ssml,
            "cues": cues,
            "billing_estimated_duration": len(text) / 15.0,
        })
    except Exception as exc:
        logger.error("Error in multi-voice processing: %s", exc)
        return jsonify({"error": "Internal server error"}), 500


@app.route("/narrate", methods=["POST"])
@limiter.limit("60 per minute")
def narrate_formula():
    """LaTeX / chemistry → spoken form (rules engine)."""
    data = request.get_json(force=True, silent=True) or {}
    formula = (data.get("formula") or "").strip()
    ftype = data.get("type") or "math"
    if not formula:
        return jsonify({"error": "No formula provided"}), 400
    spoken = narrator.narrate(formula, formula_type=ftype)
    return jsonify({
        "formula": formula,
        "type": ftype,
        "spoken": spoken,
        "complexity": narrator.estimate_complexity(formula),
        "tokens": narrator.get_breakdown(formula),
    })


@app.route("/synthesize", methods=["POST"])
@limiter.limit("20 per minute")
def synthesize():
    try:
        data = request.get_json(force=True, silent=True) or {}
        text = (data.get("text") or "").strip()
        voice_id = str(data.get("voice_id", "default")).strip()
        speed = float(data.get("speed", 1.0))

        if not text:
            return jsonify({"error": "No text provided"}), 400
        if len(text) > 10000:
            return jsonify({"error": "Text too long (max 10000 chars)"}), 400
        if not (0.5 <= speed <= 2.0):
            return jsonify({"error": "Speed must be between 0.5 and 2.0"}), 400
        if not re.match(r"^[a-zA-Z0-9_-]+$", voice_id):
            return jsonify({"error": "Invalid voice_id format"}), 400

        # Full-passage cache via fragment cache
        cached_audio, cached_meta = frag_cache.get_or_none(text, voice_id, speed)
        if cached_audio is not None:
            headers = {
                "Content-Type": "audio/mpeg",
                "X-Cache": "HIT",
                "Cache-Control": "public, max-age=3600",
            }
            if cached_meta.get("cues"):
                headers["X-Visual-Cues"] = str(len(cached_meta["cues"]))
            return cached_audio, 200, headers

        segments = enrich_segments(parser.segment_text(text))
        complexity = calculate_complexity(segments)
        ssml = ssml_gen.generate_ssml(segments, complexity=complexity)
        cues = parser.build_visual_sync_cues(segments)

        # Prefetch / reuse per-formula fragment cache for instant STEM playback
        fragment_hits = 0
        for seg in segments:
            if seg.get("type") not in ("math", "chemistry", "physics"):
                continue
            key_text = seg.get("spoken") or seg.get("content") or ""
            frag = frag_cache.get_audio(key_text, voice_id, speed)
            if frag:
                fragment_hits += 1
            else:
                # Store a lightweight placeholder fragment so subsequent hits are warm
                placeholder = (key_text or "formula").encode("utf-8")[:64]
                mock_frag = b"\xff\xfb\x90\x44" * max(8, len(placeholder))
                frag_cache.set_audio(key_text, mock_frag, voice_id, speed)
                frag_cache.set_meta(
                    key_text,
                    {
                        "spoken": key_text,
                        "type": seg.get("type"),
                        "latex": seg.get("content"),
                    },
                    voice_id,
                    speed,
                )

        # MOCK SYNTHESIS (Azure/provider wired in fastapi_server.py)
        time.sleep(min(0.5, complexity * 0.05))
        mock_audio = b"\xff\xfb\x90\x44" * max(100, len(text))

        frag_cache.set_audio(text, mock_audio, voice_id, speed)
        frag_cache.set_meta(
            text,
            {
                "complexity": complexity,
                "cues": cues,
                "segment_count": len(segments),
                "fragment_hits": fragment_hits,
                "ssml_sha": hashlib.sha256(ssml.encode()).hexdigest()[:16],
            },
            voice_id,
            speed,
        )

        return mock_audio, 200, {
            "Content-Type": "audio/mpeg",
            "X-Cache": "MISS",
            "X-Fragment-Hits": str(fragment_hits),
            "X-Complexity": str(complexity),
            "Cache-Control": "public, max-age=3600",
        }
    except ValueError as exc:
        return jsonify({"error": f"Invalid parameter: {exc}"}), 400
    except Exception as exc:
        logger.error("Error in /synthesize: %s", exc)
        return jsonify({"error": "Synthesis failed"}), 500


@app.route("/cues", methods=["POST"])
@limiter.limit("60 per minute")
def build_cues_only():
    """Return FormulaPane visual-sync cues without synthesizing audio."""
    data = request.get_json(force=True, silent=True) or {}
    text = (data.get("text") or "").strip()
    if not text:
        return jsonify({"error": "No text provided"}), 400
    segments = enrich_segments(parser.segment_text(text))
    cues = parser.build_visual_sync_cues(segments)
    return jsonify({"cues": cues, "segments": segments, "complexity": calculate_complexity(segments)})


if __name__ == "__main__":
    port = int(os.getenv("PORT", 5005))
    app.run(host="127.0.0.1", port=port)
