"""Smoke-test prepared Windows plugin environments, one per distribution.

Pass a resource directory and a test root containing plugins-gx/<name> and
plugins-runtime/<name>. This runs installed plugin code, never downloads it.
"""

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

# Use representative objects where possible. Other tests check that importing
# a plugin doesn't interfere with compiling, drawing or encoding a scene.
CASES = {
    "manim-circuit": ("from manim_circuit import Resistor", "Resistor()"),
    "manim-algorithm": ("from manim_algorithm import Node", "Node(5)"),
    "manim-cad_drawing_utils": (
        "from manim_cad_drawing_utils import Round_Corners",
        "Round_Corners(Triangle().scale(2),0.3)",
    ),
    "manim-chessrender": ("from manim_chessrender import ChessBoard", "ChessBoard()"),
    "manim-dsa": ("from manim_dsa import MArray", "MArray([1, 2, 3])"),
    "manim-astronomy": ("from manim_Astronomy import Planet", "Planet(radius=.5)"),
    "manim-chemistry": (
        "from manim_chemistry import BohrAtom",
        "BohrAtom(e=3, p=3, n=3)",
    ),
    "manim-voiceover": ("from manim_voiceover import VoiceoverScene", "Circle()"),
    "manim-fonts": ("from manim_fonts import RegisterFont", "Text('Font')"),
    "manim-slides": ("from manim_slides import Slide", "Circle()"),
    "manim-code-blocks-redux": ("import manim_code_blocks", "Square()"),
}
CE = {"manim-slides", "manim-circuit", "chanim"}
INCOMPATIBLE = {
    "manim-physics",
    "manim-data-structures",
    "manim-editor",
    "manim-svg-animations",
    "manim-gearbox",
}


def test_render(resources, fixtures, name):
    engine = "ce" if name in CE else "gx"
    runtime = "runtime" if engine == "ce" else "gx"
    folder = fixtures / ("plugins-" + runtime) / name
    assert (folder / "active.json").exists(), folder
    imports, obj = CASES.get(name, ("import " + name.replace("-", "_"), "Circle()"))
    base = {"manim-slides": "Slide", "manim-voiceover": "VoiceoverScene"}.get(
        name, "Scene"
    )
    source = f"""from manim import *
{imports}
class Example({base}):
    def construct(self):
        self.add({obj})
        self.wait(0.25)
"""
    if name == "manim-ml":
        source = """from manim import *
from manim_ml.neural_network import Convolutional2DLayer, FeedForwardLayer, NeuralNetwork
config.pixel_height=700
config.pixel_width=1900
config.frame_height=7.0
config.frame_width=7.0
class Example(ThreeDScene):
    def construct(self):
        network = NeuralNetwork([
            Convolutional2DLayer(1,7,3,filter_spacing=0.32),
            Convolutional2DLayer(3,5,3,filter_spacing=0.32),
            Convolutional2DLayer(5,3,3,filter_spacing=0.18),
            FeedForwardLayer(3), FeedForwardLayer(3),
        ],layer_spacing=0.25).move_to(ORIGIN)
        self.add(network)
        self.play(network.make_forward_pass_animation())
"""
    if name == "manim-chessrender":
        source = source.replace(
            "self.add(ChessBoard())",
            "board = ChessBoard(); board.initialize_board(); self.add(board.board)",
        )
    request = dict(
        engine=engine,
        q="l",
        fps=15,
        path="main.py",
        scene="Example",
        work=dict(files=[dict(path="main.py", source=source)]),
    )
    runner = resources / "runner"
    if not runner.exists():
        runner = resources.parent / "runner"
    with tempfile.TemporaryDirectory() as temp:
        result = subprocess.run(
            [
                resources / runtime / "python.exe",
                "-B",
                "-X",
                "utf8",
                runner / "render.py",
            ],
            input=json.dumps(request),
            cwd=temp,
            env=dict(os.environ, KINET_PLUGIN_DIR=str(folder)),
            encoding="utf8",
            capture_output=True,
            timeout=60,
        )
        assert result.returncode == 0, (result.stderr + result.stdout)[-1300:]
        assert (Path(temp) / "video.mp4").stat().st_size > 500
    print("PASS", engine, name, flush=True)


if __name__ == "__main__":
    resources, fixtures = map(lambda p: Path(p).resolve(), sys.argv[1:])
    catalogue = Path(__file__).resolve().parents[1] / "src/catalogue.json"
    failed = []
    for item in json.loads(catalogue.read_text(encoding="utf8")):
        name = item["name"].lower()
        if name in INCOMPATIBLE:
            continue
        try:
            test_render(resources, fixtures, name)
        except Exception as error:
            print("FAIL", name, error, flush=True)
            failed.append(name)
    if failed:
        raise SystemExit(str(failed))
