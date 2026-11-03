"""
Redis-cached audio fragments for instant STEM TTS playback.

Caches per-formula (or per-segment) synthesized audio so repeated
equations like E=mc² or H₂O resolve without re-synthesis.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
from typing import Any, Dict, Optional

logger = logging.getLogger(__name__)

try:
    import redis
except ImportError:  # pragma: no cover
    redis = None


class FragmentCache:
    """Thin Redis wrapper for formula audio fragments + cue metadata."""

    PREFIX = "tts:frag:"
    META_PREFIX = "tts:fragmeta:"
    DEFAULT_TTL = int(os.getenv("TTS_FRAGMENT_TTL", str(60 * 60 * 24 * 7)))  # 7 days

    def __init__(self, client=None) -> None:
        self._client = client
        if self._client is None:
            self._client = self._connect()

    def _connect(self):
        if redis is None:
            logger.warning("redis package not installed; fragment cache disabled")
            return None
        try:
            client = redis.Redis(
                host=os.getenv("REDIS_HOST", "localhost"),
                port=int(os.getenv("REDIS_PORT", 6379)),
                password=os.getenv("REDIS_PASSWORD") or None,
                db=int(os.getenv("REDIS_DB", 0)),
                decode_responses=False,
                socket_timeout=5,
                socket_connect_timeout=5,
            )
            client.ping()
            logger.info("FragmentCache connected to Redis")
            return client
        except Exception as exc:
            logger.warning("FragmentCache Redis unavailable: %s", exc)
            return None

    @property
    def available(self) -> bool:
        return self._client is not None

    @staticmethod
    def make_key(text: str, voice: str = "default", speed: float = 1.0, kind: str = "audio") -> str:
        raw = f"{kind}:{text}:{voice}:{speed:.3f}"
        digest = hashlib.sha256(raw.encode("utf-8")).hexdigest()
        return digest

    def get_audio(self, text: str, voice: str = "default", speed: float = 1.0) -> Optional[bytes]:
        if not self._client:
            return None
        key = self.PREFIX + self.make_key(text, voice, speed, "audio")
        try:
            data = self._client.get(key)
            if data:
                logger.debug("Fragment cache HIT %s", key[:16])
            return data
        except Exception as exc:
            logger.warning("Fragment get failed: %s", exc)
            return None

    def set_audio(
        self,
        text: str,
        audio: bytes,
        voice: str = "default",
        speed: float = 1.0,
        ttl: Optional[int] = None,
    ) -> bool:
        if not self._client or not audio:
            return False
        key = self.PREFIX + self.make_key(text, voice, speed, "audio")
        try:
            self._client.setex(key, ttl or self.DEFAULT_TTL, audio)
            return True
        except Exception as exc:
            logger.warning("Fragment set failed: %s", exc)
            return False

    def get_meta(self, text: str, voice: str = "default", speed: float = 1.0) -> Optional[Dict[str, Any]]:
        if not self._client:
            return None
        key = self.META_PREFIX + self.make_key(text, voice, speed, "meta")
        try:
            raw = self._client.get(key)
            if not raw:
                return None
            return json.loads(raw.decode("utf-8"))
        except Exception as exc:
            logger.warning("Fragment meta get failed: %s", exc)
            return None

    def set_meta(
        self,
        text: str,
        meta: Dict[str, Any],
        voice: str = "default",
        speed: float = 1.0,
        ttl: Optional[int] = None,
    ) -> bool:
        if not self._client:
            return False
        key = self.META_PREFIX + self.make_key(text, voice, speed, "meta")
        try:
            payload = json.dumps(meta, ensure_ascii=False).encode("utf-8")
            self._client.setex(key, ttl or self.DEFAULT_TTL, payload)
            return True
        except Exception as exc:
            logger.warning("Fragment meta set failed: %s", exc)
            return False

    def get_or_none(self, text: str, voice: str = "default", speed: float = 1.0):
        """Return (audio_bytes, meta) if both present, else (None, None)."""
        audio = self.get_audio(text, voice, speed)
        meta = self.get_meta(text, voice, speed)
        if audio is not None:
            return audio, meta or {}
        return None, None


# Module-level singleton for convenience
fragment_cache = FragmentCache()
