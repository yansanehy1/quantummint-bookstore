"""
Quantummint AI Voice Cloning API — Modal (serverless GPU) version with security hardening.

Security:
  * Requires QUANTUMMINT_TTS_API_KEY env var — every generate call must present the
    Bearer token via HTTP Authorization header.
  * Uploads capped at 15MB and strictly under /tmp via path.resolve + basename sanitize.
  * Text split into < 450 char chunks by paragraph/sentence per project memory rule.
  * Rate limiting applied via SlowAPI.
"""
import os
import re
import uuid
import secrets
import logging
from pathlib import Path
from typing import List

import modal
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Depends, status
from fastapi.responses import FileResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

# ──────────────────────────── Image / App setup ──────────────────────────────
image = modal.Image.debian_slim().pip_install(
    "TTS==0.22.0",
    "torch==2.1.0",
    "torchaudio==2.1.0",
    "fastapi",
    "python-multipart",
    "slowapi",
)

app = modal.App("quantummint-voice-clone")
web_app = FastAPI(title="Quantummint Voice Cloning (Modal)")

limiter = Limiter(key_func=get_remote_address)
web_app.state.limiter = limiter
web_app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
security = HTTPBearer(auto_error=False)

# ──────────────────────────── Runtime constants ──────────────────────────────
MAX_TEXT_CHARS = 450          # per chunk
MAX_TOTAL_TEXT = MAX_TEXT_CHARS * 4
MAX_UPLOAD_BYTES = 15 * 1024 * 1024  # 15MB
ALLOWED_LANGS = {"en", "es", "fr", "de", "pt", "it", "nl", "pl", "tr", "ru", "ja", "zh", "ko", "ar"}
ALLOWED_EXTS = {".wav", ".mp3", ".flac", ".ogg", ".m4a"}
API_KEY_SECRET = os.environ.get("QUANTUMMINT_TTS_API_KEY")
if not API_KEY_SECRET:
    # Modal secrets can be configured via: `modal secret create quantummint-tts QUANTUMMINT_TTS_API_KEY=<value>`
    raise RuntimeError(
        "QUANTUMMINT_TTS_API_KEY is not set. Create the Modal secret and attach it."
    )
_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("quantummint-modal-tts")

# ──────────────────────────── Helpers ────────────────────────────────────────
async def require_api_key(credentials: HTTPAuthorizationCredentials = Depends(security)):
    if not credentials or not credentials.credentials:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing API key")
    if not secrets.compare_digest(credentials.credentials.strip(), API_KEY_SECRET):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid API key")


def safe_tmp_path(filename: str, suffix_hint: str = ".wav") -> Path:
    basename = Path(filename).name or f"file{suffix_hint}"
    sanitized = _SAFE_NAME_RE.sub("_", basename)
    if not sanitized or sanitized.startswith("."):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid filename")
    ext = Path(sanitized).suffix.lower() or suffix_hint
    if ext not in ALLOWED_EXTS and suffix_hint not in ALLOWED_EXTS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Disallowed file extension")
    base = Path("/tmp").resolve()
    path = (base / f"qmt_{uuid.uuid4().hex}_{sanitized}").resolve()
    if not str(path).startswith(str(base) + "/"):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid filename escape attempt")
    return path


def split_450_chunks(text: str) -> List[str]:
    text = text.replace("\r\n", "\n")
    paragraphs = [p for p in re.split(r"\n\s*\n+", text) if p.strip()]
    chunks: List[str] = []

    def _split_sentences(para: str) -> List[str]:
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
                if len(sentence) > MAX_TEXT_CHARS:
                    buf = ""
                    for w in sentence.split(" "):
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
        for piece in _split_sentences(para):
            chunks.append(piece)
    return chunks


# ──────────────────────────── Modal GPU worker ───────────────────────────────
def download_model():
    from TTS.api import TTS
    TTS("tts_models/multilingual/multi-dataset/xtts_v2")


@app.cls(image=image, gpu="T4", keep_warm=0)
class VoiceCloner:
    @modal.enter()
    def load_model(self):
        from TTS.api import TTS
        import torch
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2").to(self.device)

    @modal.method()
    def clone(self, text: str, ref_audio_bytes: bytes, language: str = "en") -> bytes:
        if len(text) > MAX_TOTAL_TEXT:
            text = text[:MAX_TOTAL_TEXT]
        job_id = uuid.uuid4().hex
        ref_path = Path(f"/tmp/qmt_ref_{job_id}.wav")
        out_path = Path(f"/tmp/qmt_out_{job_id}.wav")
        with open(ref_path, "wb") as f:
            f.write(ref_audio_bytes)
        try:
            # Ensure we synthesize only the first 450-char chunk here.
            # If callers need full concatenation, they iterate themselves.
            first_chunk = (split_450_chunks(text) or [text[:MAX_TEXT_CHARS]])[0][:MAX_TEXT_CHARS]
            self.tts.tts_to_file(
                text=first_chunk,
                speaker_wav=str(ref_path),
                language=language.lower(),
                file_path=str(out_path),
            )
            with open(out_path, "rb") as f:
                data = f.read()
            return data
        finally:
            for p in (ref_path, out_path):
                try:
                    if p.exists():
                        p.unlink()
                except OSError:
                    pass


# ──────────────────────────── Web API endpoints ──────────────────────────────
@modal.asgi_app()
def fastapi_app():

    @web_app.get("/health")
    @limiter.limit("60/minute")
    async def health():
        return {
            "status": "ok",
            "provider": "modal",
            "max_text_chars_per_chunk": MAX_TEXT_CHARS,
            "max_total_chars": MAX_TOTAL_TEXT,
            "max_upload_mb": MAX_UPLOAD_BYTES // (1024 * 1024),
        }

    @web_app.post("/generate", dependencies=[Depends(require_api_key)])
    @limiter.limit("30/minute")
    async def generate_audio(
        text: str = Form(...),
        reference_audio: UploadFile = File(...),
        language: str = Form("en"),
    ):
        text_length = len(text or "")
        if text_length == 0:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "text is empty")
        if text_length > MAX_TOTAL_TEXT:
            raise HTTPException(
                status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                f"text exceeds {MAX_TOTAL_TEXT} characters",
            )
        if language.lower() not in ALLOWED_LANGS:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Unsupported language: {language}")

        # Persist reference audio with an allowlisted size & path.
        original_name = Path(reference_audio.filename or "ref.wav").name or "ref.wav"
        dest = safe_tmp_path(original_name, ".wav")

        written = 0
        with open(dest, "wb") as buffer:
            while True:
                chunk = await reference_audio.read(256 * 1024)
                if not chunk:
                    break
                written += len(chunk)
                if written > MAX_UPLOAD_BYTES:
                    buffer.close()
                    try:
                        dest.unlink()
                    except OSError:
                        pass
                    raise HTTPException(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "File too large")
                buffer.write(chunk)

        with open(dest, "rb") as fp:
            ref_bytes = fp.read()
        try:
            dest.unlink()
        except OSError:
            pass

        cloner = VoiceCloner()
        generated_audio = cloner.clone.remote(text, ref_bytes, language.lower())

        temp_out = Path(f"/tmp/qmt_final_{uuid.uuid4().hex}.wav")
        with open(temp_out, "wb") as f:
            f.write(generated_audio)

        log.info("modal/generate ok size=%d", len(generated_audio))
        return FileResponse(str(temp_out), media_type="audio/wav")

    return web_app
