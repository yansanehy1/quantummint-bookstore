import pytest
from parser import STEMParser
from ssml_gen import SSMLGenerator
from formula_narrator import FormulaNarrator


def test_latex_recognition():
    parser = STEMParser()
    text = "The energy is $E=mc^2$ and the volume is $$V=L^3$$."
    fragments = parser.detect_stem_fragments(text)

    assert len(fragments) == 2
    assert fragments[0]["type"] in ("math", "physics")
    assert fragments[0]["content"] == "E=mc^2"
    assert fragments[1]["type"] in ("math", "physics")
    assert fragments[1]["content"] == "V=L^3"


def test_chemistry_recognition():
    parser = STEMParser()
    text = "Mixing H2O and NaCl creates a solution."
    fragments = parser.detect_stem_fragments(text)

    assert len(fragments) >= 2
    types = [f["type"] for f in fragments]
    contents = [f["content"] for f in fragments]

    assert "chemistry" in types
    assert "H2O" in contents
    assert "NaCl" in contents


def test_physics_unicode_recognition():
    parser = STEMParser()
    text = "Einstein wrote E = mc² which changed physics."
    fragments = parser.detect_stem_fragments(text)
    assert any(f["type"] in ("physics", "math") for f in fragments)


def test_integral_segmentation():
    parser = STEMParser()
    text = r"Evaluate $\int_a^b f(x)dx$ carefully."
    fragments = parser.detect_stem_fragments(text)
    assert len(fragments) == 1
    assert "int" in fragments[0]["content"]


def test_ssml_generation():
    gen = SSMLGenerator()
    segments = [
        {"type": "text", "content": "The formula is "},
        {"type": "math", "content": "E=mc^2"},
    ]
    ssml = gen.generate_ssml(segments)

    assert "<speak" in ssml
    assert "<prosody" in ssml
    assert "E equals m c squared" in ssml
    assert "<emphasis" in ssml
    assert "<break" in ssml


def test_complexity_adjustment():
    gen = SSMLGenerator()
    segments = [{"type": "text", "content": "Simple text"}]

    ssml_simple = gen.generate_ssml(segments, complexity=1.0)
    assert 'rate="medium"' in ssml_simple or 'rate="fast"' in ssml_simple

    ssml_complex = gen.generate_ssml(segments, complexity=10.0)
    assert 'rate="slow"' in ssml_complex


def test_chemistry_pronunciation():
    gen = SSMLGenerator()
    assert gen.formula_to_speech("H2O", "chemistry") == "water"
    assert gen.formula_to_speech("CO2", "chemistry") == "carbon dioxide"
    assert gen.formula_to_speech("C6H12O6", "chemistry") == "glucose"
    # Fallback spelling
    assert "H 2" in gen.formula_to_speech("H2", "chemistry")


def test_integral_pronunciation():
    narrator = FormulaNarrator()
    spoken = narrator.narrate(r"\int_a^b f(x)dx")
    assert "integral" in spoken.lower()
    assert "from" in spoken.lower()
    assert "a" in spoken.lower()
    assert "b" in spoken.lower()


def test_visual_sync_cues():
    parser = STEMParser()
    text = "Recall that $E=mc^2$ defines rest energy."
    segments = parser.segment_text(text)
    # Attach spoken forms like the server does
    narrator = FormulaNarrator()
    for seg in segments:
        if seg["type"] in ("math", "chemistry", "physics"):
            seg["spoken"] = narrator.narrate(seg["content"], formula_type=seg["type"])
    cues = parser.build_visual_sync_cues(segments)
    assert len(cues) >= 1
    assert cues[0]["type"] == "formula"
    assert "atMs" in cues[0]
    assert cues[0]["payload"] == "E=mc^2"


def test_context_aware_derivation_slower():
    gen = SSMLGenerator()
    segments = [
        {
            "type": "math",
            "content": r"\frac{d}{dx}(x^2)",
            "complexity": 8,
            "context": "derivation",
        }
    ]
    ssml = gen.generate_ssml(segments, complexity=8)
    assert 'rate="slow"' in ssml
