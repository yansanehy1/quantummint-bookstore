import sys
import os

sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from stem_parser import STEMParser
from ssml_gen import SSMLGenerator
from formula_narrator import FormulaNarrator


def test_all():
    parser = STEMParser()
    gen = SSMLGenerator()
    narrator = FormulaNarrator()

    # Test 1: LaTeX fragments
    text = "The energy is $E=mc^2$ and the volume is $$V=L^3$$."
    frags = parser.detect_stem_fragments(text)
    assert len(frags) == 2, f"Expected 2, got {len(frags)}"
    assert frags[0]["content"] == "E=mc^2"
    assert frags[1]["content"] == "V=L^3"

    # Test 2: Chemistry
    text_chem = "Mixing H2O and NaCl."
    frags_chem = parser.detect_stem_fragments(text_chem)
    contents = [f["content"] for f in frags_chem]
    assert "H2O" in contents, "H2O missing"
    assert "NaCl" in contents, "NaCl missing"

    # Test 3: Intelligent pronunciation
    spoken = narrator.narrate("E=mc^2")
    assert spoken == "E equals m c squared", spoken
    assert narrator.narrate("H2O", "chemistry") == "water"
    assert "H 2" in narrator.narrate("H2", "chemistry")
    integral = narrator.narrate(r"\int_a^b f(x)dx")
    assert "integral" in integral and "from" in integral

    # Test 4: SSML
    segments = [{"type": "text", "content": "Hello "}, {"type": "math", "content": "E=mc^2"}]
    ssml = gen.generate_ssml(segments)
    assert "E equals m c squared" in ssml
    assert "<emphasis" in ssml
    assert "<break" in ssml

    # Test 5: Context-aware complexity
    ssml_slow = gen.generate_ssml(
        [{"type": "text", "content": "Simple text"}],
        complexity=10.0,
    )
    assert 'rate="slow"' in ssml_slow

    # Test 6: Visual sync cues
    segs = parser.segment_text("Recall that $E=mc^2$ defines rest energy.")
    for s in segs:
        if s["type"] in ("math", "chemistry", "physics"):
            s["spoken"] = narrator.narrate(s["content"], formula_type=s["type"])
    cues = parser.build_visual_sync_cues(segs)
    assert cues and cues[0]["type"] == "formula"
    assert cues[0]["payload"] == "E=mc^2"

    print("ALL TESTS PASSED")


if __name__ == "__main__":
    try:
        test_all()
    except Exception as e:
        print(f"TEST FAILED: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
