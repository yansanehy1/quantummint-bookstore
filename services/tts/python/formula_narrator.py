"""
LaTeX / ChemML → speech rules engine for QuantumMint STEM TTS.

Intelligent Pronunciation: renders formulas with proper pauses, emphasis,
and scientific terminology (e.g. "E equals m c squared",
"the integral from a to b of f of x dx").
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET
from typing import Any, Dict, List, Optional


class FormulaNarrator:
    """Universal STEM Formula Narration Engine."""

    def __init__(self) -> None:
        self.greek_alphabet = {
            r"\\alpha": "alpha", r"\\beta": "beta", r"\\gamma": "gamma", r"\\delta": "delta",
            r"\\epsilon": "epsilon", r"\\varepsilon": "epsilon", r"\\zeta": "zeta",
            r"\\eta": "eta", r"\\theta": "theta", r"\\vartheta": "theta",
            r"\\iota": "iota", r"\\kappa": "kappa", r"\\lambda": "lambda", r"\\mu": "mu",
            r"\\nu": "nu", r"\\xi": "xi", r"\\pi": "pi", r"\\varpi": "pi",
            r"\\rho": "rho", r"\\sigma": "sigma", r"\\tau": "tau", r"\\upsilon": "upsilon",
            r"\\phi": "phi", r"\\varphi": "phi", r"\\chi": "chi", r"\\psi": "psi",
            r"\\omega": "omega",
            r"\\Gamma": "Capital Gamma", r"\\Delta": "Capital Delta",
            r"\\Theta": "Capital Theta", r"\\Lambda": "Capital Lambda",
            r"\\Xi": "Capital Xi", r"\\Pi": "Capital Pi", r"\\Sigma": "Capital Sigma",
            r"\\Upsilon": "Capital Upsilon", r"\\Phi": "Capital Phi",
            r"\\Psi": "Capital Psi", r"\\Omega": "Capital Omega",
        }

        self.operators = {
            r"\\pm": "plus or minus", r"\\mp": "minus or plus",
            r"\\times": "times", r"\\div": "divided by", r"\\cdot": "times",
            r"\\ast": "asterisk", r"\\star": "star", r"\\circ": "composition",
            r"\\infty": "infinity", r"\\propto": "is proportional to",
            r"\\neq": "is not equal to", r"\\approx": "is approximately",
            r"\\sim": "is similar to", r"\\cong": "is congruent to",
            r"\\equiv": "is equivalent to",
            r"\\leq": "is less than or equal to", r"\\geq": "is greater than or equal to",
            r"\\ll": "is much less than", r"\\gg": "is much greater than",
            r"\\forall": "for all", r"\\exists": "there exists",
            r"\\in": "is an element of", r"\\notin": "is not an element of",
            r"\\subset": "is a subset of", r"\\supset": "is a superset of",
            r"\\subseteq": "is a subset or equal to", r"\\supseteq": "is a superset or equal to",
            r"\\cup": "union", r"\\cap": "intersection", r"\\emptyset": "empty set",
            r"\\partial": "partial", r"\\nabla": "del", r"\\int": "integral of",
            r"\\iint": "double integral of", r"\\iiint": "triple integral of",
            r"\\oint": "contour integral of",
            r"\\sum": "summation of", r"\\prod": "product of",
            r"\\lim": "limit", r"\\log": "logarithm", r"\\ln": "natural log",
            r"\\exp": "exponential",
            r"\\sin": "sine", r"\\cos": "cosine", r"\\tan": "tangent",
            r"\\sec": "secant", r"\\csc": "cosecant", r"\\cot": "cotangent",
            r"\\arcsin": "arc sine", r"\\arccos": "arc cosine", r"\\arctan": "arc tangent",
            r"\\angle": "angle", r"\\perp": "is perpendicular to",
            r"\\parallel": "is parallel to",
            r"\\vec": "vector", r"\\hat": "hat", r"\\bar": "bar",
            r"\\rightarrow": "approaches", r"\\leftarrow": "left arrow",
            r"\\Rightarrow": "implies", r"\\Leftrightarrow": "if and only if",
            r"\\mapsto": "maps to", r"\\hbar": "h bar",
            r"\\langle": "bra", r"\\rangle": "ket", r"\\dagger": "dagger",
            r"\\otimes": "tensor product", r"\\oplus": "direct sum",
            r"\\det": "determinant", r"\\tr": "trace",
        }

        self.extended_operators = {
            r"\\ominus": "circled minus", r"\\odot": "dotted product",
            r"\\leftrightarrow": "left right arrow",
            r"\\longrightarrow": "long right arrow",
        }

        self.special_units = {
            "H2O": "water", "CO2": "carbon dioxide", "NaCl": "sodium chloride",
            "NaOH": "sodium hydroxide", "HCl": "hydrochloric acid",
            "H2SO4": "sulfuric acid", "NH3": "ammonia", "CH4": "methane",
            "C6H12O6": "glucose", "KMnO4": "potassium permanganate",
            "Fe2O3": "iron three oxide", "CaCO3": "calcium carbonate",
            # Note: short formulas like H2/O2/N2 fall through to letter-digit spelling
            # so SSML can emphasize individual atoms when no common name applies.
            "Ω": "Ohm", "Pa": "Pascal", "J": "Joule", "V": "Volt",
            "W": "Watt", "Hz": "Hertz", "N": "Newton", "C": "Coulomb",
            "T": "Tesla", "mol": "mole",
        }

        # IPA-ish phoneme hints for SSML <phoneme> (Azure SAPI alphabet)
        self.phoneme_hints = {
            "pi": "paɪ",
            "theta": "ˈθeɪtə",
            "lambda": "ˈlæmdə",
            "mu": "mjuː",
            "sigma": "ˈsɪɡmə",
            "omega": "oʊˈmeɪɡə",
            "alpha": "ˈælfə",
            "beta": "ˈbeɪtə",
            "gamma": "ˈɡæmə",
            "delta": "ˈdɛltə",
            "phi": "faɪ",
            "psi": "saɪ",
            "chi": "kaɪ",
            "nabla": "ˈnæblə",
            "joule": "dʒuːl",
        }

        self.symbol_metadata = {
            "E": ("E", "Energy"),
            "m": ("m", "Mass"),
            "c": ("speed of light", "Universal constant, speed of light in vacuum"),
            "G": ("G", "Gravitational constant or Gibbs Free Energy"),
            "λ": ("wavelength", "Distance between consecutive peaks of a wave"),
            "π": ("pi", "Ratio of a circle's circumference to its diameter"),
            "h": ("Planck's constant", "Quantum of action"),
            "k": ("Boltzmann constant", "Relates temperature and energy"),
            "R": ("Ideal gas constant", "Gas constant in the equation of state"),
            "F": ("Force or Faraday constant", "Depends on context"),
            "V": ("Voltage or volume", "Depends on context"),
            "I": ("Current", "Electric current"),
            "p": ("momentum or pressure", "Depends on context"),
            "q": ("charge", "Electric charge"),
            "a": ("acceleration", "Rate of change of velocity"),
        }

        self._unicode_super = str.maketrans("⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻", "0123456789+-")
        self._unicode_sub = str.maketrans("₀₁₂₃₄₅₆₇₈₉₊₋", "0123456789+-")

    # ------------------------------------------------------------------
    # Public entry points
    # ------------------------------------------------------------------

    def narrate(self, formula: str, formula_type: str = "math") -> str:
        if not formula:
            return ""
        if formula_type == "chemistry" or self._looks_like_chemistry(formula):
            return self.narrate_chemistry(formula)
        if "<math" in formula:
            return self.narrate_mathml(formula)
        return self.narrate_latex(formula)

    def narrate_latex(self, latex: str) -> str:
        latex = latex.strip()
        latex = latex.translate(self._unicode_super).translate(self._unicode_sub)

        # mhchem
        latex = re.sub(r"\\ce\{([^}]+)\}", lambda m: f" {self.narrate_chemistry(m.group(1))} ", latex)

        # Known chemical shortcuts embedded in math
        for chem, spoken in self.special_units.items():
            if re.fullmatch(re.escape(chem), latex.replace("_", "").replace("{", "").replace("}", "")):
                return spoken

        latex = self._handle_structural_constructs(latex)
        latex = self._handle_scripts(latex)
        latex = self._handle_environments(latex)

        # Greek + operators (longest keys first to avoid partial matches)
        combined = {**self.greek_alphabet, **self.operators, **self.extended_operators}
        for pattern, replacement in sorted(combined.items(), key=lambda kv: -len(kv[0])):
            latex = re.sub(pattern + r"(?![a-zA-Z])", f" {replacement} ", latex)

        for symbol, spoken in self.special_units.items():
            latex = latex.replace(symbol, f" {spoken} ")

        # ASCII operators
        latex = latex.replace("=", " equals ")
        latex = latex.replace("+", " plus ")
        latex = re.sub(r"(?<![eE])-(?=\s*[A-Za-z0-9])", " minus ", latex)
        latex = latex.replace("*", " times ")
        latex = latex.replace("/", " divided by ")
        latex = latex.replace("<", " is less than ")
        latex = latex.replace(">", " is greater than ")

        # Juxtaposed variables: mc → m c  (physics product notation)
        latex = self._space_juxtaposed_letters(latex)

        # dx / dy differentials often left as "dx"
        latex = re.sub(r"\b([d∂])\s*([a-zA-Z])\b", r"d \2", latex)

        latex = latex.replace("\\", "").replace("{", "").replace("}", "")
        latex = re.sub(r"[\[\]\(\)]", " ", latex)
        latex = re.sub(r"\s+", " ", latex).strip()
        return latex

    def narrate_chemistry(self, formula: str) -> str:
        cleaned = (
            formula.replace("_", "")
            .replace("{", "")
            .replace("}", "")
            .replace("\\", "")
            .translate(self._unicode_sub)
            .strip()
        )
        if cleaned in self.special_units:
            return self.special_units[cleaned]

        # Spell out: H2O → "H 2 O"
        parts: List[str] = []
        for ch in cleaned:
            if ch.isdigit() or ch.isalpha() or ch in "+-":
                parts.append(ch)
        spoken = " ".join(parts)
        return spoken if spoken else cleaned

    def narrate_mathml(self, mathml: str) -> str:
        try:
            root = ET.fromstring(mathml)
            return re.sub(r"\s+", " ", self._parse_mathml_element(root)).strip()
        except Exception:
            return "Unable to narrate MathML content"

    def get_breakdown(self, formula: str) -> List[Dict[str, str]]:
        tokens: List[Dict[str, str]] = []
        sorted_symbols = sorted(self.symbol_metadata.keys(), key=len, reverse=True)
        remaining = formula
        for symbol in sorted_symbols:
            start = 0
            while True:
                idx = remaining.find(symbol, start)
                if idx == -1:
                    break
                spoken, definition = self.symbol_metadata[symbol]
                tokens.append({
                    "symbol": symbol,
                    "spoken": spoken,
                    "definition": definition,
                    "offset": str(idx),
                })
                start = idx + len(symbol)
        tokens.sort(key=lambda x: int(x["offset"]))
        return tokens

    def get_phoneme(self, word: str) -> Optional[str]:
        return self.phoneme_hints.get(word.lower())

    def estimate_complexity(self, formula: str) -> float:
        score = 1.0
        score += len(re.findall(r"\\frac|\\int|\\sum|\\prod|\\partial|\\sqrt", formula)) * 1.5
        score += len(re.findall(r"[_^\\{\\}]", formula)) * 0.25
        score += len(re.findall(r"\\begin\{", formula)) * 2.0
        return min(score, 10.0)

    # ------------------------------------------------------------------
    # Structural handlers
    # ------------------------------------------------------------------

    def _handle_structural_constructs(self, text: str) -> str:
        # Nested fractions (few passes)
        for _ in range(6):
            updated = re.sub(
                r"\\frac\{([^{}]+)\}\{([^{}]+)\}",
                r" the fraction \1 over \2 ",
                text,
            )
            if updated == text:
                break
            text = updated

        text = re.sub(r"\\sqrt\[([^\]]+)\]\{([^{}]+)\}", r" the \1th root of \2 ", text)
        text = re.sub(r"\\sqrt\{([^{}]+)\}", r" the square root of \1 ", text)

        # Integrals with limits: \int_{a}^{b} or \int_a^b
        text = re.sub(
            r"\\int\s*_\{([^}]+)\}\s*\^\{([^}]+)\}",
            r" the integral from \1 to \2 of ",
            text,
        )
        text = re.sub(
            r"\\int\s*_([A-Za-z0-9]+)\s*\^([A-Za-z0-9]+)",
            r" the integral from \1 to \2 of ",
            text,
        )
        text = re.sub(r"\\int\s*_\{([^}]+)\}", r" the integral over \1 of ", text)
        text = re.sub(r"\\int\b", " the integral of ", text)

        # f(x)dx style after integral cleanup
        text = re.sub(
            r"([a-zA-Z])\(([^)]+)\)\s*d([a-zA-Z])",
            r"\1 of \2 d \3",
            text,
        )

        text = re.sub(
            r"\\sum\s*_\{([^}]+)\}\s*\^\{([^}]+)\}",
            r" the summation from \1 to \2 of ",
            text,
        )
        text = re.sub(
            r"\\lim\s*_\{([^}]+)\}",
            r" the limit as \1 of ",
            text,
        )
        return text

    def _handle_scripts(self, text: str) -> str:
        text = text.replace("^2", " squared").replace("^3", " cubed")
        text = re.sub(r"\^\{2\}", " squared", text)
        text = re.sub(r"\^\{3\}", " cubed", text)
        text = re.sub(r"([A-Za-z0-9])\^\{([^}]+)\}", r"\1 to the power of \2", text)
        text = re.sub(r"([A-Za-z0-9])\^([A-Za-z0-9])", r"\1 to the power of \2", text)
        text = re.sub(r"([A-Za-z0-9])_\{([^}]+)\}", r"\1 sub \2", text)
        text = re.sub(r"([A-Za-z0-9])_([A-Za-z0-9]+)", r"\1 sub \2", text)
        return text

    def _handle_environments(self, text: str) -> str:
        def parse_matrix(match: re.Match) -> str:
            content = match.group(1)
            rows = [r for r in re.split(r"\\\\", content) if r.strip()]
            num_rows = len(rows) or 1
            num_cols = max((len(row.split("&")) for row in rows), default=1)
            spoken_rows = [row.replace("&", " and ") for row in rows]
            return (
                f" a {num_rows} by {num_cols} matrix containing "
                + ". Next row: ".join(spoken_rows)
            )

        for mtype in ("matrix", "pmatrix", "bmatrix", "vmatrix", "Vmatrix"):
            text = re.sub(
                rf"\\begin\{{{mtype}\}}(.+?)\\end\{{{mtype}\}}",
                parse_matrix,
                text,
                flags=re.DOTALL,
            )

        text = re.sub(
            r"\\begin\{cases\}(.+?)\\end\{cases\}",
            r" defined as follows: \1 ",
            text,
            flags=re.DOTALL,
        )
        text = re.sub(
            r"\\begin\{align\*?\}(.+?)\\end\{align\*?\}",
            lambda m: " a sequence of aligned equations: "
            + m.group(1).replace("&", " resulting in ").replace("\\\\", ". Next equation: "),
            text,
            flags=re.DOTALL,
        )
        return text

    def _parse_mathml_element(self, element: ET.Element) -> str:
        tag = element.tag.split("}")[-1]
        children = list(element)

        if tag == "mfrac" and len(children) >= 2:
            return (
                f" the fraction {self._parse_mathml_element(children[0])} "
                f"over {self._parse_mathml_element(children[1])} "
            )
        if tag == "msqrt":
            return f" the square root of {' '.join(self._parse_mathml_element(c) for c in children)} "
        if tag == "msup" and len(children) >= 2:
            base = self._parse_mathml_element(children[0])
            exp = self._parse_mathml_element(children[1]).strip()
            if exp == "2":
                return f" {base} squared "
            if exp == "3":
                return f" {base} cubed "
            return f" {base} to the power of {exp} "
        if tag == "msub" and len(children) >= 2:
            return (
                f" {self._parse_mathml_element(children[0])} "
                f"sub {self._parse_mathml_element(children[1])} "
            )
        if tag in ("mi", "mn", "mo"):
            return f" {element.text or ''} "
        return " ".join(self._parse_mathml_element(c) for c in children)

    @staticmethod
    def _space_juxtaposed_letters(text: str) -> str:
        """Turn product notation like 'mc' into 'm c' while keeping words intact."""
        protected = {
            "the", "fraction", "over", "integral", "from", "to", "of", "summation",
            "limit", "as", "square", "root", "equals", "plus", "minus", "times",
            "divided", "by", "power", "squared", "cubed", "sub", "partial",
            "sine", "cosine", "tangent", "logarithm", "natural", "log",
            "alpha", "beta", "gamma", "delta", "theta", "lambda", "mu", "pi",
            "sigma", "omega", "phi", "psi", "chi", "rho", "tau", "eta",
            "capital", "vector", "matrix", "containing", "next", "row",
            "approaches", "implies", "and", "or", "not", "element",
        }

        def repl(match: re.Match) -> str:
            word = match.group(0)
            if word.lower() in protected or len(word) > 6:
                return word
            # Only split short all-letter runs typical of variables
            if word.isalpha() and word.islower() and 2 <= len(word) <= 4:
                return " ".join(word)
            if word.isalpha() and len(word) <= 3 and word[0].isupper():
                # Emc style after bad join — rare; keep as letters if mixed case product
                if any(c.islower() for c in word[1:]):
                    return " ".join(word)
            return word

        return re.sub(r"[A-Za-z]+", repl, text)

    @staticmethod
    def _looks_like_chemistry(formula: str) -> bool:
        cleaned = formula.replace("_", "").replace("{", "").replace("}", "")
        return bool(re.fullmatch(r"(?:[A-Z][a-z]?\d*){1,8}", cleaned))


# Global instance
narrator = FormulaNarrator()
