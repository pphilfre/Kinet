"""Render approved scenes through ManimGX’s native Rust frame or take pipeline."""

import subprocess
import time
import sys
from pathlib import Path

import manimgx
from manimgx import _engine, config
from manimgx.cli.scenes import load, pick


class FormulaText(manimgx.Text):
    """Plain GX labels for CE markup, retaining numeric sub/superscripts."""

    def __init__(self, text, **kwargs):
        import html
        import re

        for tag, digits in (("sub", "₀₁₂₃₄₅₆₇₈₉₊₋"), ("sup", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻")):
            table = str.maketrans("0123456789+-", digits)
            text = re.sub(
                f"<{tag}>(.*?)</{tag}>", lambda m: m[1].translate(table), text
            )
        super().__init__(html.unescape(re.sub("<[^>]+>", "", text)), **kwargs)


def expose_manim():
    # Reuse loaded GX classes, including for plugins using CE's nested paths.
    # Loading the same file twice would create incompatible Mobject types.
    import logging

    if not hasattr(manimgx, "logger"):
        manimgx.logger = logging.getLogger("manim")
    if not hasattr(manimgx, "MarkupText"):
        manimgx.MarkupText = FormulaText
    # CE plugins still call getter methods for GX properties.
    for prop in ("width", "height", "z_index"):
        if not hasattr(manimgx.Mobject, "get_" + prop):
            setattr(
                manimgx.Mobject, "get_" + prop, lambda obj, key=prop: getattr(obj, key)
            )
    cfg = type(config)
    if cfg.frame_width.fset is None:

        def set_width(self, width):
            # GX has one scale. Fit the requested horizontal span to the output.
            if width <= 0:
                raise ValueError("frame_width must be positive")
            self.frame_height = width * self.pixel_height / self.pixel_width

        cfg.frame_width = cfg.frame_width.setter(set_width)
    sys.modules["manim"] = manimgx
    for name, module in tuple(sys.modules.items()):
        if name.startswith("manimgx."):
            sys.modules.setdefault("manim" + name[7:], module)
    for symbol, paths in {
        "rotation_matrix": "utils.space_ops",
        "VMobject": "mobject.mobject mobject.types.vectorized_mobject mobject.value_tracker",
        "Dot": "mobject.geometry.arc mobject.geometry.line mobject.geometry.polygram",
        "MathTex": "mobject.text.tex_mobject mobject.text.text_mobject",
        "Axes": "mobject.graphing.coordinate_systems mobject.graphing.functions",
        "Sphere": "mobject.three_d.three_dimensions",
        "Scene": "scene.scene scene.three_d_scene",
        "Animation": "animation.animation",
        "FadeIn": "animation.fading",
        "ManimColor": "utils.color utils.color.core",
    }.items():
        module = sys.modules[getattr(manimgx, symbol).__module__]
        for path in paths.split():
            sys.modules.setdefault("manim." + path, module)


def adapt_loaded_plugins(module):
    # The scene has already imported these classes. Keep existing installations
    # working without modifying any distribution files on disk.
    pieces = sys.modules.get("manim_chessrender.mobjects.chess_piece")
    if pieces is not None:
        # The wheel references its bundled .ico images by stem.
        def image(path, *args, **kwargs):
            if isinstance(path, (str, Path)) and not Path(path).suffix:
                asset = Path(path).with_suffix(".ico")
                if asset.is_file():
                    path = asset
            return manimgx.ImageMobject(path, *args, **kwargs)

        pieces.ImageMobject = image

    corners = sys.modules.get("manim_cad_drawing_utils.round_corners")
    if corners is not None:
        # GX owns immutable point buffers. Use its native polygon operation
        # instead of letting the CE helper mutate an array view in place.
        original_round = corners.Round_Corners

        def round_corners(mob, radius=0.2):
            if hasattr(mob, "round_corners"):
                return mob.round_corners(radius=radius)
            return original_round(mob, radius)

        for namespace in (
            vars(module),
            vars(corners),
            vars(sys.modules["manim_cad_drawing_utils"]),
        ):
            for key, value in list(namespace.items()):
                if value is original_round:
                    namespace[key] = round_corners

    grid = sys.modules.get("manim_ml.utils.mobjects.gridded_rectangle")
    if grid is None:
        return
    # This subclass stores color before its rectangle exists. The inherited
    # GX setter calls the subclass set_color recursively.
    grid.GriddedRectangle.color = None
    # GX builds transform targets before the nested succession starts.
    # Give each sliding filter its geometry before the shifts are captured.
    conv = sys.modules.get(
        "manim_ml.neural_network.layers.convolutional_2d_to_convolutional_2d"
    )
    if conv is not None:
        create = conv.Create

        def show_filter(obj, *args, **kwargs):
            if not isinstance(obj, conv.Filters):
                return create(obj, *args, **kwargs)
            obj.add(obj.input_rectangles, obj.connective_lines, obj.output_rectangles)
            return manimgx.FadeIn(obj, **kwargs)

        conv.Create = show_filter

    group = manimgx.AnimationGroup
    original = group.__init__

    def initialize(self, *animations, **kwargs):
        original(self, *animations, **kwargs)
        if not self.animations:
            # ManimML includes empty transitions between its populated layers.
            original(self, manimgx.Wait(run_time=self.run_time), **kwargs)

    group.__init__ = initialize


def render(
    root: Path,
    path: str,
    scene: str,
    height: int,
    fps: int,
    *,
    record=False,
    crf=17,
    encoder_name="libx264",
    preview=False, width=None,
):
    started = time.perf_counter()
    # Initialise wgpu while loading the project, without starting another interpreter.
    _engine.start_gpu()
    # Resolve existing CE imports in all project files without rewriting strings or comments.
    expose_manim()
    sys.path.insert(0, str(root))
    source = root / path
    print(f"ManimGX · compiling {scene} for the Rust player", flush=True)
    module = load(source)
    adapt_loaded_plugins(module)
    kind = pick(source, module, scene)
    width = width or round(height * 8 / 9) * 2
    config.pixel_width, config.pixel_height, config.frame_rate = width, height, fps
    if not record:
        # The ManimGX feeder packs each frame into native records before the
        # Rust player draws it. Keep pixels on the native path through x264.
        film = kind().render(
            video=root / "encoding.mp4",
            preset="ultrafast" if preview else "veryfast",
            crf=crf,
        )
        (root / "encoding.mp4").rename(root / "video.mp4")
        print(
            f"Rust GPU · {film.frame_count} frames · {width}×{height} at {fps} fps · {time.perf_counter() - started:.2f}s",
            flush=True,
        )
        return
    # In take mode the entire Python scene finishes before the first frame is drawn.
    from imageio_ffmpeg import get_ffmpeg_exe
    from manimgx.audio.sound import RATE

    take = root / "scene.take"
    evaluation = time.perf_counter()
    with take.open("wb") as stream:
        film = kind().render(take=stream.write)
    sound = film.soundtrack()
    evaluation = time.perf_counter() - evaluation
    del film
    player = _engine.Replay(take.read_bytes())
    print(
        f"Rust replay · {player.frames} frames · {width}×{height} at {fps} fps",
        flush=True,
    )
    if player.size != (width, height) or player.fps != fps:
        raise ValueError("Scene changed the requested video format during construction")

    # Replay returns RGBA pixels. Encode only after the take was accepted in full.
    command = [
        get_ffmpeg_exe(),
        "-loglevel",
        "error",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgba",
        "-s",
        f"{width}x{height}",
        "-r",
        str(fps),
        "-i",
        "-",
    ]
    audio = root / "sound.f32"
    if sound is not None:
        sound.astype("<f4", copy=False).tofile(audio)
        command += [
            "-f",
            "f32le",
            "-ar",
            str(RATE),
            "-ac",
            str(sound.shape[1]),
            "-i",
            str(audio),
            "-c:a",
            "aac",
        ]
    command += [
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-preset",
        "veryfast",
        "-crf",
        str(crf),
        "-movflags",
        "+faststart",
        str(root / "encoding.mp4"),
    ]

    def encode(args):
        drawing = transfer = 0.0
        begin = time.perf_counter()
        with subprocess.Popen(
            args,
            stdin=subprocess.PIPE,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        ) as encoder:
            for first, count in player.timeline:
                before = time.perf_counter()
                frame = player.render(first)
                drawing += time.perf_counter() - before
                before = time.perf_counter()
                for _ in range(count):
                    encoder.stdin.write(frame)
                transfer += time.perf_counter() - before
            encoder.stdin.close()
            flushed = time.perf_counter()
            if encoder.wait():
                raise RuntimeError("FFmpeg failed while encoding the ManimGX take")
        print(
            f"Take evaluation {evaluation:.3f}s | GPU + readback {drawing:.3f}s | pipe + encoder backpressure {transfer:.3f}s | encoder drain {time.perf_counter() - flushed:.3f}s | replay wall {time.perf_counter() - begin:.3f}s",
            flush=True,
        )

    try:
        if encoder_name in ("h264_nvenc", "h264_amf", "h264_videotoolbox"):
            hw = (
                command[: command.index("-c:v")]
                + [
                    "-c:v",
                    encoder_name,
                    "-pix_fmt",
                    "yuv420p",
                    "-b:v",
                    {14: "24M", 17: "12M", 23: "6M"}[crf],
                    "-y",
                ]
                + command[command.index("-movflags") :]
            )
            try:
                encode(hw)
            except (OSError, RuntimeError) as error:
                print(
                    f"{encoder_name} unavailable ({error}). Retrying with CPU x264.",
                    flush=True,
                )
                (root / "encoding.mp4").unlink(missing_ok=True)
                encode(command)
        else:
            encode(command)
        (root / "encoding.mp4").rename(root / "video.mp4")
    finally:
        audio.unlink(missing_ok=True)
        take.unlink(missing_ok=True)
