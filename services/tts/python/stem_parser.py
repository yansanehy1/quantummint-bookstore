"""
Automatic STEM Recognition for QuantumMint TTS.

Detects mathematical expressions, chemical formulas, and physics equations
in real time and emits segment metadata for SSML + visual sync.
"""

from __future__ import annotations

import logging
import re
from typing import Any, Dict, List, Optional, Tuple

logger = logging.getLogger(__name__)


class STEMParser:
    """
    Formula-aware parser that segments narrative text into plain speech
    and STEM fragments (math / chemistry / physics / dialogue / steps).
    """

    # Display / inline LaTeX and common environments
    LATEX_PATTERN = (
        r"\$\$(.{0,2000}?)\$\$"
        r"|\\\[(.{0,2000}?)\\\]"
        r"|\\\((.{0,800}?)\\\)"
        r"|\$([^\$\n]{1,800}?)\$"
        r"|\\begin\{(?:equation|align|gather|eqnarray)\*?\}(.{0,2000}?)\\end\{(?:equation|align|gather|eqnarray)\*?\}"
    )

    # Unicode-aware chemistry: H2O, H₂O, C6H12O6, Fe2O3, NaCl…
    CHEM_PATTERN = (
        r"\b(?:(?:[A-Z][a-z]?(?:[₀-₉0-9]{1,3})?)+"
        r"(?:[₊⁻⁺−+\-][A-Z][a-z]?(?:[₀-₉0-9]{1,3})?)*)\b"
    )

    # Plain / unicode physics-style equations outside $…$
    # e.g. E = mc², F = ma, V = IR, λ = h/p
    PHYSICS_PATTERN = (
        r"(?<![A-Za-z0-9_/\\$])"
        r"([A-Za-zα-ωΑ-ΩℏλμσπθφψΩ∇∂]"
        r"(?:[_₀-₉0-9]{0,3})?"
        r"\s*=\s*"
        r"[A-Za-z0-9α-ωΑ-Ω²³¹⁰⁴⁵⁶⁷⁸⁹₊₋⁺⁻⋅·×÷/\^\{\}_\\\-+\s]{1,60})"
        r"(?![A-Za-z0-9_/\\$])"
    )

    DIALOGUE_PATTERN = r"^(?:[A-Z][a-zA-Z\s]{1,20}:|Q:|A:|Narrator:)\s*(.*)$"
    STEP_PATTERN = r"^(?:Step\s*\d+:|\d+\.|(?:First|Second|Third|Next|Finally|Firstly)ly?,)\s*(.*)$"

    # Context keywords used for tone/speed adaptation
    DERIVATION_HINTS = (
        "derive", "derivation", "proof", "prove", "expand", "simplify",
        "therefore", "hence", "thus", "substituting", "rearranging",
    )
    DEFINITION_HINTS = (
        "defined as", "definition", "means that", "is called", "denotes",
        "represents", "where", "let ", "we define",
    )

    EXCLUDED_CHEM_WORDS = {
        "He", "In", "As", "At", "Be", "No", "Am", "If", "Is", "To", "On",
        "Or", "Of", "An", "All", "USA", "UK", "API", "ID", "PDF", "HTML",
        "CSS", "SQL", "CPU", "GPU", "AI", "ML", "STEM", "TTS", "SSML",
    }

    SUBSCRIPT_MAP = str.maketrans("₀₁₂₃₄₅₆₇₈₉₊₋", "0123456789+-")
    SUPERSCRIPT_MAP = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻", "0123456789+-")

    def __init__(self) -> None:
        self._latex_re = re.compile(self.LATEX_PATTERN, re.DOTALL)
        self._chem_re = re.compile(self.CHEM_PATTERN)
        self._physics_re = re.compile(self.PHYSICS_PATTERN)
        self._dialogue_re = re.compile(self.DIALOGUE_PATTERN, re.MULTILINE)
        self._step_re = re.compile(self.STEP_PATTERN, re.MULTILINE)

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def detect_stem_fragments(self, text: str) -> List[Dict[str, Any]]:
        if not isinstance(text, str) or not text:
            return []

        text = text[:20000]
        fragments: List[Dict[str, Any]] = []

        self._collect_latex(text, fragments)
        self._collect_physics(text, fragments)
        self._collect_dialogue(text, fragments)
        self._collect_steps(text, fragments)
        self._collect_chemistry(text, fragments)

        fragments.sort(key=lambda x: (x["start"], -x["end"]))
        return self._dedupe_overlaps(fragments)

    def segment_text(self, text: str) -> List[Dict[str, Any]]:
        """Split text into ordered plain-text and STEM segments."""
        fragments = self.detect_stem_fragments(text)
        segments: List[Dict[str, Any]] = []
        last_end = 0

        for frag in fragments:
            if frag["start"] > last_end:
                plain = text[last_end:frag["start"]]
                if plain:
                    segments.append({
                        "type": "text",
                        "content": plain,
                        "start": last_end,
                        "end": frag["start"],
                        "complexity": 0.0,
                        "context": self._infer_context(plain),
                    })
            enriched = dict(frag)
            enriched.setdefault("complexity", self._fragment_complexity(frag))
            enriched.setdefault(
                "context",
                self._infer_context(self._window(text, frag["start"], frag["end"])),
            )
            segments.append(enriched)
            last_end = frag["end"]

        if last_end < len(text):
            plain = text[last_end:]
            if plain:
                segments.append({
                    "type": "text",
                    "content": plain,
                    "start": last_end,
                    "end": len(text),
                    "complexity": 0.0,
                    "context": self._infer_context(plain),
                })

        return segments

    def build_visual_sync_cues(
        self,
        segments: List[Dict[str, Any]],
        chars_per_second: float = 14.0,
    ) -> List[Dict[str, Any]]:
        """
        Estimate narration timestamps so FormulaPane can show LaTeX/ChemML
        at the exact spoken moment.
        """
        cues: List[Dict[str, Any]] = []
        elapsed_ms = 0.0
        cps = max(chars_per_second, 1.0)

        for seg in segments:
            seg_type = seg.get("type", "text")
            content = seg.get("content", "") or ""
            spoken_len = len(seg.get("spoken") or content)
            complexity = float(seg.get("complexity") or 0.0)
            context = seg.get("context") or "neutral"

            # Context-aware rate: slower for derivations, faster for definitions
            rate = 1.0
            if context == "derivation" or complexity >= 6:
                rate = 0.72
            elif context == "definition" and complexity < 3:
                rate = 1.15
            elif seg_type in ("math", "chemistry", "physics"):
                rate = 0.85

            duration_ms = int((spoken_len / (cps * rate)) * 1000)
            duration_ms = max(duration_ms, 250 if seg_type == "text" else 600)

            if seg_type in ("math", "chemistry", "physics"):
                cues.append({
                    "type": "formula",
                    "atMs": int(elapsed_ms),
                    "durationMs": duration_ms,
                    "payload": content,
                    "formulaType": "chemistry" if seg_type == "chemistry" else "block",
                    "stemType": seg_type,
                    "spoken": seg.get("spoken"),
                    "complexity": complexity,
                    "context": context,
                    "latex": content if seg_type != "chemistry" else None,
                    "chemml": content if seg_type == "chemistry" else None,
                })
            elif seg_type == "step":
                cues.append({
                    "type": "step",
                    "atMs": int(elapsed_ms),
                    "durationMs": duration_ms,
                    "payload": content,
                })

            elapsed_ms += duration_ms

        return cues

    # ------------------------------------------------------------------
    # Detectors
    # ------------------------------------------------------------------

    def _collect_latex(self, text: str, fragments: List[Dict[str, Any]]) -> None:
        try:
            for match in self._latex_re.finditer(text):
                content = next((g for g in match.groups() if g is not None), None)
                if not content:
                    continue
                content = content.strip()
                if not content or len(content) > 1500:
                    continue
                stem_type = self._classify_latex(content)
                fragments.append({
                    "type": stem_type,
                    "content": content,
                    "original": match.group(0),
                    "start": match.start(),
                    "end": match.end(),
                    "display": "block" if match.group(0).startswith(("$$", "\\[", "\\begin")) else "inline",
                })
        except Exception as exc:
            logger.warning("LaTeX parsing error: %s", exc)

    def _collect_physics(self, text: str, fragments: List[Dict[str, Any]]) -> None:
        try:
            for match in self._physics_re.finditer(text):
                content = match.group(1).strip()
                # Skip if already covered by LaTeX
                if any(f["start"] <= match.start() < f["end"] for f in fragments):
                    continue
                # Require at least one digit, unicode superscript, or multi-token RHS
                rhs = content.split("=", 1)[-1]
                if not re.search(r"[0-9²³¹⁰⁴⁵⁶⁷⁸⁹\\^/]", rhs) and len(rhs.strip()) < 2:
                    continue
                fragments.append({
                    "type": "physics",
                    "content": self._normalize_unicode_math(content),
                    "original": match.group(0),
                    "start": match.start(),
                    "end": match.end(),
                    "display": "inline",
                })
        except Exception as exc:
            logger.warning("Physics parsing error: %s", exc)

    def _collect_dialogue(self, text: str, fragments: List[Dict[str, Any]]) -> None:
        try:
            for match in self._dialogue_re.finditer(text):
                fragments.append({
                    "type": "dialogue",
                    "content": match.group(1),
                    "original": match.group(0),
                    "start": match.start(),
                    "end": match.end(),
                })
        except Exception as exc:
            logger.warning("Dialogue parsing error: %s", exc)

    def _collect_steps(self, text: str, fragments: List[Dict[str, Any]]) -> None:
        try:
            for match in self._step_re.finditer(text):
                if any(f["start"] <= match.start() < f["end"] for f in fragments):
                    continue
                fragments.append({
                    "type": "step",
                    "content": match.group(1),
                    "original": match.group(0),
                    "start": match.start(),
                    "end": match.end(),
                })
        except Exception as exc:
            logger.warning("Step parsing error: %s", exc)

    def _collect_chemistry(self, text: str, fragments: List[Dict[str, Any]]) -> None:
        try:
            for match in self._chem_re.finditer(text):
                raw = match.group(0)
                content = raw.translate(self.SUBSCRIPT_MAP)
                if content in self.EXCLUDED_CHEM_WORDS:
                    continue

                has_digit = any(ch.isdigit() for ch in content)
                upper_count = sum(1 for ch in content if ch.isupper())
                is_chemistry = has_digit or (upper_count >= 2 and len(content) >= 3)
                if not is_chemistry:
                    continue
                if any(f["start"] <= match.start() < f["end"] for f in fragments):
                    continue

                fragments.append({
                    "type": "chemistry",
                    "content": content,
                    "original": raw,
                    "start": match.start(),
                    "end": match.end(),
                    "display": "inline",
                })
        except Exception as exc:
            logger.warning("Chemistry parsing error: %s", exc)

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _classify_latex(self, content: str) -> str:
        if re.search(r"\\ce\{|\\chemfig|\\rightarrow|\\rightleftharpoons", content):
            return "chemistry"
        if re.search(r"\\int|\\sum|\\frac|\\partial|\\nabla|\\hbar|\\vec", content):
            return "math"
        if re.search(r"[=≈≅≠≤≥]", content) and re.search(r"[A-Za-z]", content):
            # Short equality likely physics-style
            if len(content) < 40 and not re.search(r"\\begin", content):
                return "physics"
        return "math"

    def _normalize_unicode_math(self, content: str) -> str:
        content = content.translate(self.SUPERSCRIPT_MAP)
        content = content.translate(self.SUBSCRIPT_MAP)
        # Convert unicode superscripts already mapped; restore ^ for speech engine
        content = re.sub(r"([A-Za-z0-9])([23])\b", r"\1^\2", content)
        return re.sub(r"\s+", " ", content).strip()

    def _fragment_complexity(self, frag: Dict[str, Any]) -> float:
        content = frag.get("content", "") or ""
        score = 0.0
        ftype = frag.get("type")
        if ftype in ("math", "physics"):
            score += 2.0
            score += len(re.findall(r"\\|[\^_{}]|\\frac|\\int|\\sum|\\partial", content)) * 0.5
            if re.search(r"\\begin\{|\\\\", content):
                score += 2.0
        elif ftype == "chemistry":
            score += 1.5
            score += max(0, len(content) - 4) * 0.1
        elif ftype == "step":
            score += 1.0
        return min(score, 10.0)

    def _infer_context(self, window: str) -> str:
        lower = (window or "").lower()
        if any(h in lower for h in self.DERIVATION_HINTS):
            return "derivation"
        if any(h in lower for h in self.DEFINITION_HINTS):
            return "definition"
        return "neutral"

    @staticmethod
    def _window(text: str, start: int, end: int, radius: int = 80) -> str:
        return text[max(0, start - radius):min(len(text), end + radius)]

    @staticmethod
    def _dedupe_overlaps(fragments: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        if not fragments:
            return []
        kept: List[Dict[str, Any]] = []
        for frag in fragments:
            overlap = next(
                (k for k in kept if not (frag["end"] <= k["start"] or frag["start"] >= k["end"])),
                None,
            )
            if overlap is None:
                kept.append(frag)
                continue
            # Prefer longer / richer STEM spans
            priority = {"math": 3, "physics": 3, "chemistry": 2, "step": 1, "dialogue": 1}
            if priority.get(frag["type"], 0) > priority.get(overlap["type"], 0) or (
                frag["end"] - frag["start"] > overlap["end"] - overlap["start"]
                and priority.get(frag["type"], 0) >= priority.get(overlap["type"], 0)
            ):
                kept.remove(overlap)
                kept.append(frag)
        kept.sort(key=lambda x: x["start"])
        return kept


# Backward-compatible alias used by older tests / imports
Parser = STEMParser
