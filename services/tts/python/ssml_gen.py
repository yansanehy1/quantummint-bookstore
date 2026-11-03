"""
SSML Integration for QuantumMint STEM TTS.

Uses Speech Synthesis Markup Language to control prosody, breaks,
and phonetic pronunciation for complex scientific content.
Context-aware narration adapts tone and speed by formula complexity.
"""

from __future__ import annotations

import html
import re
from typing import Any, Dict, List, Optional, Union

from formula_narrator import FormulaNarrator


class SSMLGenerator:
    """
    Intelligent Pronunciation + SSML builder.

    - Renders formulas with pauses, emphasis, and scientific terminology
    - Slows down for derivations / high complexity
    - Speeds up for short definitions
    """

    def __init__(self) -> None:
        self.voices = {
            "narrative": "en-US-AriaNeural",
            "text": "en-US-AriaNeural",
            "tutor": "en-US-GuyNeural",
            "character": "en-US-JennyNeural",
            "formula": "en-US-DavisNeural",
            "math": "en-US-DavisNeural",
            "physics": "en-US-DavisNeural",
            "chemistry": "en-US-DavisNeural",
            "dialogue": "en-US-JennyNeural",
            "step": "en-US-GuyNeural",
        }
        self.narrator = FormulaNarrator()

    def formula_to_speech(self, formula: str, type: str = "math") -> str:
        """Converts a formula piece to spoken text with scientific rules."""
        return self.narrator.narrate(formula, formula_type=type)

    def generate_ssml(
        self,
        segments: List[Dict[str, Any]],
        voice_map: Optional[Union[Dict[str, str], float, int]] = None,
        complexity: Optional[float] = None,
    ) -> str:
        """
        Wrap segments in SSML with multi-voice support and adaptive prosody.

        Compatibility:
          - generate_ssml(segments, voice_map={...})
          - generate_ssml(segments, complexity=10.0)
          - generate_ssml(segments, 10.0)  # positional complexity (Flask server)
        """
        if isinstance(voice_map, (int, float)):
            complexity = float(voice_map)
            voice_map = None

        voices = {**self.voices, **(voice_map or {})}
        overall = float(complexity) if complexity is not None else self._estimate_overall_complexity(segments)

        parts: List[str] = [
            "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' "
            "xmlns:mstts='https://www.w3.org/2001/mstts' xml:lang='en-US'>"
        ]

        for seg in segments:
            seg_type = seg.get("type") or "text"
            content = seg.get("content") or ""
            if not str(content).strip() and seg_type == "text":
                continue

            seg_complexity = float(seg.get("complexity") or overall)
            context = seg.get("context") or "neutral"
            rate = self._rate_for(seg_type, seg_complexity, context, overall)
            pitch = self._pitch_for(seg_type, context)
            voice = voices.get(seg_type, voices.get("narrative", "en-US-AriaNeural"))

            parts.append(f'<voice name="{html.escape(voice, quote=True)}">')

            if seg_type in ("text", "narrative"):
                safe = self._escape(content)
                parts.append(f'<prosody rate="{rate}" pitch="{pitch}">{safe}</prosody>')

            elif seg_type in ("math", "chemistry", "physics"):
                spoken = seg.get("spoken") or self.formula_to_speech(content, seg_type)
                seg["spoken"] = spoken
                # Visual sync marker (consumed by cue builders; harmless in Azure SSML as comment)
                parts.append(f"<!--STEM_CUE:{seg_type}:{html.escape(content[:120])}-->")
                parts.append('<break time="300ms"/>')
                emphasized = self._with_phonemes(spoken)
                parts.append(
                    f'<prosody rate="{rate}" pitch="{pitch}">'
                    f'<emphasis level="strong">{emphasized}</emphasis>'
                    f"</prosody>"
                )
                parts.append('<break time="300ms"/>')

            elif seg_type == "dialogue":
                parts.append(
                    f'<prosody rate="{rate}" pitch="+10%">{self._escape(content)}</prosody>'
                )

            elif seg_type == "step":
                parts.append('<break time="500ms"/>')
                parts.append(
                    f'<prosody rate="{rate}" pitch="-5%">'
                    f'<emphasis level="moderate">{self._escape(content)}</emphasis>'
                    f"</prosody>"
                )
                parts.append('<break time="500ms"/>')

            else:
                parts.append(self._escape(str(content)))

            parts.append("</voice>")

        parts.append("</speak>")
        return "".join(parts)

    # ------------------------------------------------------------------
    # Prosody helpers
    # ------------------------------------------------------------------

    def _rate_for(
        self,
        seg_type: str,
        seg_complexity: float,
        context: str,
        overall: float,
    ) -> str:
        # High complexity or derivation → slower
        if context == "derivation" or seg_complexity >= 7 or overall >= 8:
            return "slow"
        if seg_type in ("math", "physics") and seg_complexity >= 4:
            return "85%"
        if context == "definition" and seg_complexity < 3:
            return "fast"
        if overall >= 5 and seg_type == "text":
            return "95%"
        return "medium"

    def _pitch_for(self, seg_type: str, context: str) -> str:
        if seg_type in ("math", "physics", "chemistry"):
            return "+5%"
        if context == "derivation":
            return "-2%"
        if context == "definition":
            return "+3%"
        return "default"

    def _with_phonemes(self, spoken: str) -> str:
        """Wrap known scientific terms with SSML phoneme hints when available."""
        tokens = re.findall(r"\w+|[^\w\s]", spoken, re.UNICODE)
        out: List[str] = []
        for tok in tokens:
            ipa = self.narrator.get_phoneme(tok)
            if ipa:
                out.append(
                    f'<phoneme alphabet="ipa" ph="{html.escape(ipa, quote=True)}">'
                    f"{self._escape(tok)}</phoneme>"
                )
            elif tok == " ":
                out.append(" ")
            else:
                out.append(self._escape(tok) if tok not in ".,;:!?" else tok)
        # Re-join preserving single spaces between word tokens
        joined = ""
        for i, t in enumerate(out):
            if i > 0 and not out[i - 1].endswith(">") and not t.startswith("<") and t not in ".,;:!?":
                if not joined.endswith(" ") and not t.startswith(" "):
                    joined += " "
            joined += t
        return joined if joined else self._escape(spoken)

    @staticmethod
    def _escape(text: str) -> str:
        return (
            html.escape(text, quote=False)
            .replace("\n", " ")
            .replace("\r", " ")
        )

    @staticmethod
    def _estimate_overall_complexity(segments: List[Dict[str, Any]]) -> float:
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
