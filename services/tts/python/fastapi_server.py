import os
import logging
import hashlib
import json
import asyncio
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, HTTPException, Request, Depends, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from fastapi.responses import StreamingResponse
import azure.cognitiveservices.speech as speechsdk
import redis
from dotenv import load_dotenv

from stem_parser import STEMParser
from ssml_gen import SSMLGenerator
from formula_narrator import FormulaNarrator
from fragment_cache import FragmentCache

# Load environment variables
load_dotenv()

# Setup Logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("tts-service")

app = FastAPI(title="QuantumMint Extended STEM TTS Orchestration Service")

# CORS Configuration
frontend_url = os.getenv('FRONTEND_URL', 'http://localhost:5173')
app.add_middleware(
    CORSMiddleware,
    allow_origins=[frontend_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize Components
parser = STEMParser()
ssml_gen = SSMLGenerator()
formula_narrator = FormulaNarrator()
frag_cache = FragmentCache()

# Redis Configuration (full-passage + fragment cache)
redis_host = os.getenv('REDIS_HOST', 'localhost')
redis_port = int(os.getenv('REDIS_PORT', 6379))
redis_password = os.getenv('REDIS_PASSWORD')
try:
    cache = redis.Redis(
        host=redis_host,
        port=redis_port,
        password=redis_password,
        decode_responses=False
    )
    cache.ping()
    logger.info("Connected to Redis")
except Exception as e:
    logger.warning(f"Redis unavailable: {e}. Operating without cache.")
    cache = None

# Azure Speech Configuration
AZURE_SPEECH_KEY = os.getenv("AZURE_SPEECH_KEY")
AZURE_SPEECH_REGION = os.getenv("AZURE_SPEECH_REGION")

# Models
class BreakdownRequest(BaseModel):
    formula: str

class BreakdownResponse(BaseModel):
    formula: str
    tokens: List[Dict[str, str]]

class TTSSegment(BaseModel):
    text: str
    voice: Optional[str] = "en-US-AriaNeural"
    type: Optional[str] = "narrative"  # narrative, formula, dialogue, step
    speed: Optional[float] = 1.0
    personal_voice_id: Optional[str] = None # For Azure Personal Voice

class TTSRequest(BaseModel):
    text: str
    user_id: str
    book_id: Optional[str] = None
    voice_map: Optional[Dict[str, str]] = None
    output_format: Optional[str] = "audio-16khz-32kbitrate-mono-mp3"

class TTSResponse(BaseModel):
    audio_url: Optional[str] = None
    audio_bytes: Optional[List[int]] = None
    segments: List[Dict[str, Any]]
    word_boundaries: Optional[List[Dict[str, Any]]] = None
    complexity: float
    duration_seconds: float
    cues: Optional[List[Dict[str, Any]]] = None
    ssml: Optional[str] = None
    fragment_hits: Optional[int] = 0

class ProcessOnlyRequest(BaseModel):
    text: str
    voice_map: Optional[Dict[str, str]] = None

class NarrateRequest(BaseModel):
    formula: str
    type: Optional[str] = "math"

# Helper functions
def get_cache_key(text: str, voice: str, speed: float):
    key_str = f"{text}:{voice}:{speed}"
    return hashlib.sha256(key_str.encode()).hexdigest()


def enrich_and_segment(text: str) -> List[Dict[str, Any]]:
    """Full STEM segmentation with spoken forms for visual sync + SSML."""
    segments = parser.segment_text(text)
    if not segments:
        segments = [{
            "type": "narrative",
            "content": text,
            "original": text,
            "start": 0,
            "end": len(text),
            "complexity": 0.0,
            "context": "neutral",
        }]
    for seg in segments:
        stype = seg.get("type")
        if stype in ("math", "chemistry", "physics"):
            seg["spoken"] = formula_narrator.narrate(seg.get("content", ""), formula_type=stype)
            if not seg.get("complexity"):
                seg["complexity"] = formula_narrator.estimate_complexity(seg.get("content", ""))
    return segments


def warm_fragment_cache(segments: List[Dict[str, Any]], voice: str = "default", speed: float = 1.0) -> int:
    """Reuse Redis-cached formula audio fragments; count hits for telemetry."""
    hits = 0
    for seg in segments:
        if seg.get("type") not in ("math", "chemistry", "physics"):
            continue
        key_text = seg.get("spoken") or seg.get("content") or ""
        cached = frag_cache.get_audio(key_text, voice, speed)
        if cached:
            hits += 1
            seg["fragment_cached"] = True
        else:
            seg["fragment_cached"] = False
    return hits

async def synthesize_speech_azure_stream(ssml: str, output_format: str):
    if not AZURE_SPEECH_KEY or not AZURE_SPEECH_REGION:
        logger.error("Azure Speech credentials missing")
        raise HTTPException(status_code=500, detail="TTS Provider not configured")

    speech_config = speechsdk.SpeechConfig(subscription=AZURE_SPEECH_KEY, region=AZURE_SPEECH_REGION)
    # Set output format
    if output_format == "audio-16khz-32kbitrate-mono-mp3":
        speech_config.set_speech_synthesis_output_format(speechsdk.SpeechSynthesisOutputFormat.Audio16Khz32KBitrateMonoMp3)
    
    # Use pull audio output stream for streaming
    pull_stream = speechsdk.audio.PullAudioOutputStream()
    audio_config = speechsdk.audio.AudioOutputConfig(stream=pull_stream)
    synthesizer = speechsdk.SpeechSynthesizer(speech_config=speech_config, audio_config=audio_config)

    # Synthesis is async
    result_future = synthesizer.speak_ssml_async(ssml)
    
    def generator():
        buffer = bytearray(4096)
        while True:
            size = pull_stream.read(buffer)
            if size == 0:
                break
            yield bytes(buffer[:size])
            
    return StreamingResponse(generator(), media_type="audio/mpeg")

async def synthesize_speech_azure(ssml: str, output_format: str, personal_voice_id: str = None):
    if not AZURE_SPEECH_KEY or not AZURE_SPEECH_REGION:
        logger.error("Azure Speech credentials missing")
        raise HTTPException(status_code=500, detail="TTS Provider not configured")

    speech_config = speechsdk.SpeechConfig(subscription=AZURE_SPEECH_KEY, region=AZURE_SPEECH_REGION)
    
    # Enable Personal Voice if ID provided
    if personal_voice_id:
        # Note: In a real production environment, you'd use PersonalVoiceSynthesisConfig
        # For this demo, we'll set the speaker profile ID property
        speech_config.set_property(speechsdk.PropertyId.SpeechServiceConnection_SpeakerId, personal_voice_id)

    if output_format == "audio-16khz-32kbitrate-mono-mp3":
        speech_config.set_speech_synthesis_output_format(speechsdk.SpeechSynthesisOutputFormat.Audio16Khz32KBitrateMonoMp3)
    
    audio_config = speechsdk.audio.AudioOutputConfig(use_default_speaker=False)
    synthesizer = speechsdk.SpeechSynthesizer(speech_config=speech_config, audio_config=audio_config)

    # Word Boundary Event to capture precise timestamps
    word_boundaries = []
    def word_boundary_handler(evt):
        word_boundaries.append({
            "text": evt.text,
            "audio_offset": evt.audio_offset / 10000,  # Convert to milliseconds
            "duration": evt.duration / 10000,
            "text_offset": evt.text_offset,
            "word_length": evt.word_length
        })

    synthesizer.word_boundary.connect(word_boundary_handler)

    # Synthesis is async
    result = await asyncio.get_event_loop().run_in_executor(
        None, lambda: synthesizer.speak_ssml_async(ssml).get()
    )

    if result.reason == speechsdk.ResultReason.SynthesizingAudioCompleted:
        return result.audio_data, result.audio_duration.total_seconds(), word_boundaries
    else:
        error_details = result.properties.get(speechsdk.PropertyId.SpeechServiceResponse_JsonErrorDetails)
        logger.error(f"Speech synthesis failed: {result.reason}. Details: {error_details}")
        raise HTTPException(status_code=500, detail=f"Speech synthesis failed: {result.reason}")

def calculate_complexity(segments: List[Dict[str, Any]]) -> float:
    score = 0.0
    for seg in segments:
        score += float(seg.get("complexity") or 0.0)
        t = seg.get("type")
        if t in ("math", "physics"):
            score += 2.0
        elif t == "chemistry":
            score += 1.5
        elif t == "step":
            score += 1.0
    return min(score, 10.0)

class MultiTTSRequest(BaseModel):
    segments: List[TTSSegment]
    user_id: str
    book_id: Optional[str] = None

# Endpoints
@app.get("/tts/health")
async def tts_health():
    return {
        "status": "ok",
        "service": "quantummint-stem-tts",
        "redis": frag_cache.available,
        "azure_configured": bool(AZURE_SPEECH_KEY and AZURE_SPEECH_REGION),
    }


@app.post("/tts/breakdown", response_model=BreakdownResponse)
async def breakdown_formula(request: BreakdownRequest):
    """
    Interactive Breakdown: Returns tokens with definitions for a formula.
    """
    tokens = formula_narrator.get_breakdown(request.formula)
    return BreakdownResponse(formula=request.formula, tokens=tokens)


@app.post("/tts/narrate")
async def narrate_formula(request: NarrateRequest):
    """LaTeX-to-speech rules engine endpoint."""
    spoken = formula_narrator.narrate(request.formula, formula_type=request.type or "math")
    return {
        "formula": request.formula,
        "type": request.type,
        "spoken": spoken,
        "complexity": formula_narrator.estimate_complexity(request.formula),
        "tokens": formula_narrator.get_breakdown(request.formula),
    }


@app.post("/tts/analyze")
async def analyze_text(request: ProcessOnlyRequest):
    """
    Automatic STEM Recognition + SSML + FormulaPane visual sync cues
    without audio synthesis (fast path for players / studio).
    """
    segments = enrich_and_segment(request.text)
    complexity = calculate_complexity(segments)
    ssml = ssml_gen.generate_ssml(segments, voice_map=request.voice_map, complexity=complexity)
    cues = parser.build_visual_sync_cues(segments)
    return {
        "segments": segments,
        "complexity": complexity,
        "ssml": ssml,
        "cues": cues,
        "visualSync": True,
    }

@app.post("/tts/multi")
async def process_multi_tts(request: MultiTTSRequest, background_tasks: BackgroundTasks):
    """
    Multi-Voice Orchestration: Combines narrator, tutor, and character voices.
    """
    # Convert segments to the format expected by SSML generator
    segments_data = []
    for seg in request.segments:
        segments_data.append({
            "type": seg.type,
            "content": seg.text,
            "voice": seg.voice,
            "speed": seg.speed
        })
    
    # Generate SSML for the whole sequence
    ssml = ssml_gen.generate_ssml(segments_data)
    
    # Synthesize
    audio_data, duration, word_boundaries = await synthesize_speech_azure(
        ssml, "audio-16khz-32kbitrate-mono-mp3"
    )
    
    # Billing Hook
    if request.user_id:
        background_tasks.add_task(report_usage, request.user_id, request.book_id, duration)
        
    return {
        "audio_bytes": list(audio_data),
        "duration_seconds": duration,
        "segments": segments_data,
        "word_boundaries": word_boundaries,
    }

@app.post("/tts/stream")
async def stream_tts(request: TTSRequest, background_tasks: BackgroundTasks):
    """
    Streaming TTS: Directly streams audio from Azure.
    Useful for long content to reduce initial latency.
    """
    try:
        segments = enrich_and_segment(request.text)
        complexity = calculate_complexity(segments)
        ssml = ssml_gen.generate_ssml(segments, request.voice_map, complexity=complexity)
        return await synthesize_speech_azure_stream(ssml, request.output_format)

    except Exception as e:
        logger.error(f"Error in stream_tts: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/tts/process", response_model=TTSResponse)
async def process_tts(request: TTSRequest, background_tasks: BackgroundTasks):
    try:
        # 1. Automatic STEM Recognition + enrichment
        segments = enrich_and_segment(request.text)
        complexity = calculate_complexity(segments)

        # 2. Context-aware SSML
        ssml = ssml_gen.generate_ssml(segments, request.voice_map, complexity=complexity)

        # 3. Visual sync cues for FormulaPane
        cues = parser.build_visual_sync_cues(segments)

        # 4. Redis fragment cache (instant playback for known formulas)
        primary_voice = (request.voice_map or {}).get("narrative", "en-US-AriaNeural")
        fragment_hits = warm_fragment_cache(segments, voice=primary_voice, speed=1.0)

        # 5. Full-passage cache
        cache_key = get_cache_key(ssml, "multi", 1.0)
        if cache and cache.exists(cache_key):
            logger.info("Cache hit for TTS")
            cached_data = cache.get(cache_key)
            meta = frag_cache.get_meta(ssml, "multi", 1.0) or {}
            return TTSResponse(
                audio_bytes=list(cached_data),
                segments=segments,
                complexity=complexity,
                duration_seconds=float(meta.get("duration_seconds") or 0),
                cues=meta.get("cues") or cues,
                ssml=ssml,
                fragment_hits=fragment_hits,
            )

        # 6. Synthesize via Azure
        audio_data, duration, word_boundaries = await synthesize_speech_azure(ssml, request.output_format)

        # Align cue timestamps with real word boundaries when available
        if word_boundaries:
            cues = _align_cues_with_boundaries(segments, cues, word_boundaries)

        # 7. Cache passage + individual STEM fragments
        if cache:
            background_tasks.add_task(cache.setex, cache_key, 3600 * 24, audio_data)
        background_tasks.add_task(
            frag_cache.set_meta,
            ssml,
            {"duration_seconds": duration, "cues": cues, "complexity": complexity},
            "multi",
            1.0,
        )
        for seg in segments:
            if seg.get("type") in ("math", "chemistry", "physics"):
                key_text = seg.get("spoken") or seg.get("content") or ""
                # Mark fragment as warm (full audio is passage-level; meta enables instant UI)
                background_tasks.add_task(
                    frag_cache.set_meta,
                    key_text,
                    {
                        "spoken": key_text,
                        "type": seg.get("type"),
                        "latex": seg.get("content"),
                        "complexity": seg.get("complexity"),
                    },
                    primary_voice,
                    1.0,
                )

        # 8. Billing Hook
        if request.user_id:
            background_tasks.add_task(report_usage, request.user_id, request.book_id, duration)

        return TTSResponse(
            audio_bytes=list(audio_data),
            segments=segments,
            word_boundaries=word_boundaries,
            complexity=complexity,
            duration_seconds=duration,
            cues=cues,
            ssml=ssml,
            fragment_hits=fragment_hits,
        )

    except Exception as e:
        logger.error(f"Error in process_tts: {e}")
        if isinstance(e, HTTPException):
            raise e
        raise HTTPException(status_code=500, detail=str(e))


def _align_cues_with_boundaries(
    segments: List[Dict[str, Any]],
    cues: List[Dict[str, Any]],
    word_boundaries: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Snap formula cues to Azure word-boundary offsets when spoken text matches."""
    if not cues or not word_boundaries:
        return cues
    aligned = []
    for cue in cues:
        spoken = (cue.get("spoken") or "").strip().lower()
        if not spoken:
            aligned.append(cue)
            continue
        first_word = spoken.split()[0] if spoken.split() else ""
        match = next(
            (wb for wb in word_boundaries if (wb.get("text") or "").lower() == first_word),
            None,
        )
        if match:
            updated = dict(cue)
            updated["atMs"] = int(match.get("audio_offset") or cue["atMs"])
            aligned.append(updated)
        else:
            aligned.append(cue)
    return aligned

async def report_usage(user_id: str, book_id: str, duration: float):
    """
    Reports usage to the PayGO billing service.
    """
    PAYGO_SERVICE_URL = os.getenv("PAYGO_SERVICE_URL", "http://localhost:5005")
    try:
        import httpx
        payload = {
            "userId": user_id,
            "productId": book_id,
            "productType": "audiobook",
            "durationSeconds": duration,
            "metadata": {"source": "tts-service", "method": "synthesis"}
        }
        async with httpx.AsyncClient() as client:
            response = await client.post(f"{PAYGO_SERVICE_URL}/api/usage/report", json=payload)
            if response.status_code == 200:
                logger.info(f"Reported usage for user {user_id}: {duration}s")
            else:
                logger.error(f"Failed to report usage: {response.text}")
    except Exception as e:
        logger.error(f"Failed to report usage: {e}")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
