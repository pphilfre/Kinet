"""Run with the CE interpreter (PyAV) after preparing both runtimes."""

import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import av
import numpy as np

RESOURCES = None


class RustReplayTest(unittest.TestCase):
    def test_record_before_replay(self):
        self.check_movie("take", "Rust replay")

    def test_native_encoder(self):
        self.check_movie("gx", "Rust GPU")

    def test_fourier_endpoint(self):
        # Compare the analytical position at six distinct frames to the pixels
        # produced by the actual Rust player, including the final hold boundary.
        source = (Path(__file__).parent / "fixtures/fourier.py").read_text(
            encoding="utf8"
        )
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder)
            self.render(work, "gx", "Rust GPU", source, "Motion", 60)
            with av.open(work / "video.mp4") as movie:
                video = movie.streams.video[0]
                self.assertAlmostEqual(
                    float(video.duration * video.time_base), 20.7, delta=0.04
                )
                targets = {162, 255, 466, 690, 800, 1122}
                for frame in movie.decode(video=0):
                    n = round(frame.time * 60)
                    if n not in targets:
                        continue
                    targets.remove(n)
                    t = 4 * math.pi * (n - 162) / 960
                    x, y = 640 - 3.8 * 90, 360
                    for k in range(1, 14, 2):
                        r = 1.4 * 4 * 90 / (math.pi * k)
                        x += r * math.cos(k * t)
                        y -= r * math.sin(k * t)
                    px, py = (
                        round(frame.width * x / 1280),
                        round(frame.height * y / 720),
                    )
                    img = frame.to_ndarray(format="rgb24")
                    patch = img[py - 4 : py + 5, px - 4 : px + 5].astype(int)
                    cyan = (patch[:, :, 1] - patch[:, :, 0] > 50) & (
                        patch[:, :, 2] > 140
                    )
                    self.assertGreater(
                        cyan.sum(), 10, f"frame {n}, predicted {(px, py)}"
                    )
                self.assertFalse(targets)

    def render(self, work, engine, expected, source, scene, fps):
        root = Path(__file__).resolve().parents[1]
        resources = RESOURCES or root / "src-tauri"
        runner = (
            resources / "runner" if (resources / "runner").is_dir() else root / "runner"
        )
        python = (
            resources / "gx/python.exe"
            if sys.platform == "win32"
            else root / ".gx/bin/python"
        )
        request = dict(
            engine=engine,
            temporary=True,
            path="slide.py",
            scene=scene,
            q="l",
            fps=fps,
            work=dict(files=[dict(path="slide.py", source=source)]),
        )
        result = subprocess.run(
            [python, "-B", "-X", "utf8", runner / "render.py"],
            cwd=work,
            input=json.dumps(request),
            encoding="utf8",
            capture_output=True,
            timeout=60,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(expected, result.stdout)

    def check_movie(self, engine, expected):
        source = """from manim import *
from pathlib import Path

class Slide(Scene):
    def construct(self):
        with Path("runs.txt").open("a") as f:
            f.write("once")
        ball = Circle(radius=.4, color=RED, fill_opacity=1).shift(LEFT)
        self.add(ball)
        self.play(ball.animate.shift(2 * RIGHT), run_time=1, rate_func=linear)
        self.wait(.2)
"""
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder)
            self.render(work, engine, expected, source, "Slide", 15)
            self.assertEqual((work / "runs.txt").read_text(), "once")
            self.assertEqual((work / "slide.py").read_text(), source)
            with av.open(work / "video.mp4") as movie:
                # The native encoder stores a hold as one sample with a longer duration.
                video = movie.streams.video[0]
                self.assertEqual(video.base_rate, 15)
                self.assertAlmostEqual(float(video.time_base * video.duration), 19 / 15)
                times = []
                centers = []
                for frame in movie.decode(video=0):
                    times.append(float(frame.pts * frame.time_base))
                    image = frame.to_ndarray(format="rgb24")
                    self.assertEqual(image.shape, (480, 854, 3))
                    centers.append(np.where(image[:, :, 0] > 180)[1].mean())
                np.testing.assert_allclose(times[:16], np.arange(16) / 15)
                self.assertAlmostEqual(centers[0], 367, delta=2)
                self.assertAlmostEqual(centers[-1], 487, delta=2)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        RESOURCES = Path(sys.argv[1]).resolve()
    unittest.main(argv=sys.argv[:1])
