"""
Quantummint AI Voice Cloning API — secure version.

Project-memory security and performance rules:
  * AI voice chunks MUST be < 450 characters; split by paragraph/sentence boundaries.
  * Strict API-key authentication, rate limiting, and payload size caps are enforced.
  * Uploaded files are restricted to a TEMP_BASEDIR that is resolved to disallow escapes.

Run with:  uvicorn quantummint_tts:app --host 0.0.0.0 --port 8000
"""
import os
import re
import uuid
import secrets
import logging
from pathlib import Path
from typing import List

import torch
from fastapi import FastAPI, UploadFile, File, Form, Header, HTTPException, Depends, status
from fastapi.responses import FileResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
from TTS.api import TTS
import uvicorn

# ──────────────────────────── Configuration ──────────────────────────────────
API_KEY = os.environ.get("QUANTUMMINT_TTS_API_KEY")
if not API_KEY:
    raise RuntimeError(
        "QUANTUMMINT_TTS_API_KEY is not set. The voice cloning API MUST require "
        "authentication to prevent GPU DoS and unbounded spend."
    )

MAX_TEXT_CHARS = 450  # Project memory rule: single chunks < 450 chars
MAX_TOTAL_TEXT_CHARS_PER_CALL = 450 * 4  # 4 chunks per request as safety upper bound
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15MB max reference audio file
ALLOWED_LANGS = {"en", "es", "fr", "de", "pt", "it", "nl", "pl", "tr", "ru", "ja", "zh", "ko", "ar"}
ALLOWED_AUDIO_EXTS = {".wav", ".mp3", ".flac", ".ogg", ".m4a"}
TEMP_BASEDIR = Path("./temp_audio").resolve()
TEMP_BASEDIR.mkdir(parents=True, exist_ok=True)
OUTPUT_BASEDIR = Path("./temp_audio_output").resolve()
OUTPUT_BASEDIR.mkdir(parents=True, exist_ok=True)

# ──────────────────────────── Logging ────────────────────────────────────────
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("quantummint-tts")

# ──────────────────────────── FastAPI setup ──────────────────────────────────
limiter = Limiter(key_func=get_remote_address)
app = FastAPI(title="Quantummint Voice Cloning API")
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

security = HTTPBearer(auto_error=False)

# ──────────────────────────── Model load ─────────────────────────────────────
log.info("Loading Quantummint AI Voice Model... This may take a minute.")
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
try:
    tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2").to(DEVICE)
except Exception as exc:  # pragma: no cover - model load failure is runtime
    log.critical("Failed to load XTTSv2: %s", exc)
    tts = None
log.info(f"Model loaded successfully on {DEVICE}!")

# ──────────────────────────── Helpers ────────────────────────────────────────
_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")

def safe_resolve(basedir: Path, filename: str, ext_allowlist=None) -> Path:
    """Return an absolute resolved path inside ``basedir`` or raise HTTPException."""
    basename = Path(filename).name  # strip any path components
    sanitized = _SAFE_NAME_RE.sub("_", basename)
    if not sanitized or sanitized.startswith("."):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid filename")
    if ext_allowlist is not None:
        ext = Path(sanitized).suffix.lower()
        if ext and ext not in ext_allowlist:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Disallowed file extension: {ext}")
    resolved = (basedir / sanitized).resolve()
    if resolved != basedir and not str(resolved).startswith(str(basedir) + os.sep):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid filename escape attempt")
    return resolved


async def require_api_key(credentials: HTTPAuthorizationCredentials = Depends(security)) -> None:
    """Require a valid Bearer API key on every endpoint that produces audio."""
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing API key")
    # Constant-time comparison for the secret
    if not secrets.compare_digest(credentials.credentials.strip(), API_KEY):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid API key")


def split_450_chunks(text: str) -> List[str]:
    """
    Split text into chunks of <= MAX_TEXT_CHARS characters each,
    splitting preferentially at paragraph breaks, then sentence boundaries.
    Project-memory rule: prevents GPU memory crashes and gives natural pacing.
    """
    text = text.replace("\r\n", "\n")
    paragraphs = [p for p in re.split(r"\n\s*\n+", text) if p.strip()]
    chunks: List[str] = []

    def _split_on_sentences(para: str) -> List[str]:
        out: List[str] = []
        sentences = re.split(r"(?<=[.!?])\s+", para)
        current = ""
        for sentence in sentences:
            candidate = (current + " " + sentence).strip() if current else sentence
            if len(candidate) <= MAX_TEXT_CHARS:
                current = candidate
            else:
                if current:
                    out.append(current)
                # If a single sentence is too long, hard-split it on word boundaries
                if len(sentence) > MAX_TEXT_CHARS:
                    words = sentence.split(" ")
                    buf = ""
                    for w in words:
                        next_buf = (buf + " " + w).strip() if buf else w
                        if len(next_buf) <= MAX_TEXT_CHARS:
                            buf = next_buf
                        else:
                            if buf:
                                out.append(buf)
                            buf = w
                    if buf:
                        out.append(buf)
                    current = ""
                else:
                    current = sentence
        if current:
            out.append(current)
        return out

    for para in paragraphs:
        for piece in _split_on_sentences(para):
            chunks.append(piece)

    return chunks

# ──────────────────────────── Endpoints ──────────────────────────────────────
@app.get("/health")
@limiter.limit("60/minute")
async def health():
    return {
        "status": "ok",
        "device": DEVICE,
        "model": "XTTSv2",
        "model_loaded": tts is not None,
        "max_text_chars_per_chunk": MAX_TEXT_CHARS,
        "max_upload_mb": MAX_UPLOAD_BYTES // (1024 * 1024),
    }


@app.post("/api/v1/clone-voice", dependencies=[Depends(require_api_key)])
@limiter.limit("30/minute")
async def clone_voice(
    text: str = Form(..., description="The text from the book chapter"),
    reference_audio: UploadFile = File(..., description="A 5-10 second clear audio sample of the creator"),
    language: str = Form("en", description="Language code, e.g., 'en' for English"),
):
    """
    Endpoint to generate cloned speech from text and a reference audio file.
    Text is split into safe <=450-char chunks; callers concatenate them downstream.
    """
    if tts is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "TTS model not loaded")

    text_length = len(text or "")
    if text_length == 0:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "text is empty")
    if text_length > MAX_TOTAL_TEXT_CHARS_PER_CALL:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            f"text must be <= {MAX_TOTAL_TEXT_CHARS_PER_CALL} characters (got {text_length})",
        )
    if language.lower() not in ALLOWED_LANGS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Unsupported language: {language}")

    # ── 1. Persist reference audio with size + ext + path checks
    original_name = Path(reference_audio.filename or "ref.wav").name or "ref.wav"
    ref_path = safe_resolve(TEMP_BASEDIR, f"ref_{uuid.uuid4().hex}_{original_name}", ext_allowlist=ALLOWED_AUDIO_EXTS)
    bytes_written = 0
    with open(ref_path, "wb") as buffer:
        while True:
            chunk = await reference_audio.read(1024 * 256)  # 256KB at a time
            if not chunk:
                break
            bytes_written += len(chunk)
            if bytes_written > MAX_UPLOAD_BYTES:
                buffer.close()
                try:
                    ref_path.unlink()
                except OSError:
                    pass
                raise HTTPException(
                    status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    f"reference_audio exceeds maximum size of {MAX_UPLOAD_BYTES // (1024*1024)}MB",
                )
            buffer.write(chunk)

    # ── 2. Split text into 450-char chunks, synthesize each, return only 1st chunk
    #     (downstream stitcher concatenates — see audioStitcher.js in backend).
    chunks = split_450_chunks(text) or [text[:MAX_TEXT_CHARS]]

    job_id = uuid.uuid4().hex
    output_paths: List[Path] = []
    try:
        for idx, chunk in enumerate(chunks):
            # Enforce per-chunk cap before inference
            if len(chunk) > MAX_TEXT_CHARS:
                chunk = chunk[:MAX_TEXT_CHARS]
            out_path = OUTPUT_BASEDIR / f"out_{job_id}_{idx:03d}.wav"
            tts.tts_to_file(
                text=chunk,
                speaker_wav=str(ref_path),
                language=language.lower(),
                file_path=str(out_path),
            )
            output_paths.append(out_path)
    finally:
        # Always clean up the reference file
        try:
            if ref_path.exists():
                ref_path.unlink()
        except OSError:
            pass

    if not output_paths:
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "TTS produced no output")

    primary = output_paths[0]
    if not primary.exists():
        raise HTTPException(status.HTTP_500_INTERNAL_SERVER_ERROR, "TTS output missing on disk")

    log.info("clone-voice success job=%s chunks=%d bytes=%d", job_id, len(chunks), primary.stat().st_size)

    response = FileResponse(
        path=str(primary),
        media_type="audio/wav",
        filename=f"quantummint_audio_{job_id}_0.wav",
    )
    response.headers["X-Total-Chunks"] = str(len(output_paths))
    response.headers["X-Job-Id"] = job_id
    return response


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
