"""Run one approved request in an isolated working directory (not a sandbox)."""
import json
import os
from pathlib import Path
import re
import runpy
import sys

root = Path.cwd()
# Windows extended-length paths confuse kpathsea's relative configuration search.
tex = Path(str(Path(__file__).resolve()).removeprefix('\\\\?\\')).parents[1] / 'TinyTeX' / 'bin' / 'windows'
os.environ['PATH'] = str(tex) + os.pathsep + os.environ.get('PATH','')
os.environ['TEXMFVAR'] = str(root / 'tex-cache')
request = json.load(sys.stdin)
q, fps = request['q'], request['fps']
crf = request.get("crf", 17)
if crf not in (14,17,23):
    raise ValueError("Invalid H.264 quality")
height = dict(l=480, m=720, h=1080, p=1440, k=2160)[q]
assert fps in (15, 24, 25, 30, 48, 50, 60)
if 'clips' in request:
    sources = []
    for key in request['clips']:
        if key == 'demo':
            sources.append(str(Path(__file__).resolve().parents[1] / 'example.mp4'))
        elif re.fullmatch('[0-9a-f-]{36}', key):
            sources.append(str(root.parent / key / 'video.mp4'))
        else:
            raise ValueError('Invalid clip')
    if not 1 <= len(sources) <= 60:
        raise ValueError('Choose 1–60 clips')
    os.environ["KINET_CRF"] = str(crf)
    sys.argv = ['join.py', str(root), json.dumps(request.get('trim')), str(height), str(fps), *sources]
    runpy.run_path(str(Path(__file__).with_name('join.py')))
    for segment in root.glob('segment-*.mp4'):
        segment.unlink()
else:
    files = request['work']['files']
    path, scene = request['path'], request['scene']
    if not re.fullmatch('[a-zA-Z_]\\w*', scene) or not any(f['path'] == path for f in files):
        raise ValueError('Select a scene')
    for item in files:
        if not re.fullmatch(r'([a-zA-Z_]\w*/)*[a-zA-Z_]\w*\.py', item['path']):
            raise ValueError('Invalid file path')
        dest = root / item['path']
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(item['source'], encoding='utf-8')
    # Resolve the selected scene only, without executing project code.
    import ast
    aspect = "16:9"
    tree = ast.parse((root / path).read_text(encoding="utf-8-sig"), filename=str(root / path))
    for node in tree.body:
        if isinstance(node, ast.ClassDef) and node.name == scene:
            for method in node.body:
                if isinstance(method, ast.FunctionDef) and method.name == "construct":
                    for stmt in method.body:
                        if (isinstance(stmt, ast.Assign) and isinstance(stmt.targets[0], ast.Name)
                                and stmt.targets[0].id == "DATA" and isinstance(stmt.value, ast.Dict)):
                            for key, value in zip(stmt.value.keys, stmt.value.values):
                                if getattr(key, "value", None) == "aspect" and isinstance(value, ast.Constant):
                                    aspect = value.value
    width = round(height * 8 / 9) * 2
    if aspect == "9:16":
        width, height = height, width
    elif aspect == "1:1":
        width = height
    if os.environ.get("KINET_PLUGIN_DIR"):
        plugins = Path(os.environ["KINET_PLUGIN_DIR"])
        manifest = plugins / "active.json"
        if manifest.exists():
            active = json.loads(manifest.read_text())
            directory = active["directory"]
            blocked = {module: name for name in active.get("disabled", [])
                       for module in active.get("modules", {}).get(name, [])}
            if blocked:
                class DisabledPlugins:
                    @staticmethod
                    def find_spec(fullname, path=None, target=None):
                        if fullname in blocked:
                            raise ModuleNotFoundError(f"{blocked[fullname]} is disabled. Enable it in Plugins.")
                sys.meta_path.insert(0, DisabledPlugins)
            if not re.fullmatch("[a-f0-9]{32}", directory):
                raise ValueError("Invalid plugin directory")
            sys.path.append(str(plugins / directory / "Lib" / "site-packages"))
        sys.path.extend(str(p) for p in sorted(plugins.glob("kinet-*.whl")))
    if request.get('engine') != 'ce':
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from gx_render import render
        render(root, path, scene, height, fps,
               width=width, crf=crf, encoder_name=request.get('encoder','libx264'), record=request.get('engine') == 'take', preview=request.get('temporary', False))
        sys.exit(0)
    sys.path.insert(0, str(root))
    import manim
    sys.modules['manimgx'] = manim

    # ManimML inserts empty transitions in forward passes. CE rejects them
    # at playback, so give each one a no-op with the same duration as on GX.
    group_init = manim.AnimationGroup.__init__
    def init_transition(self, *animations, **kwargs):
        group_init(self, *animations, **kwargs)
        if not self.animations and 'manim_ml' in sys.modules:
            group_init(self, manim.Wait(run_time=self.run_time), **kwargs)

    manim.AnimationGroup.__init__ = init_transition
    sys.argv = ['manim', '-q'+q, '--fps', str(fps), '--media_dir', 'media',
                '--verbosity', 'WARNING', '--disable_caching', path, scene]
    if aspect in ("9:16", "1:1"):
        sys.argv[1:2] = ["-r", f"{width},{height}"]
        manim.config.frame_width = 8 * width / height
    try:
        runpy.run_module('manim', run_name='__main__')
    except SystemExit as exit:
        if exit.code:
            raise
    movies = [p for p in Path('media').rglob('*.mp4') if 'partial_movie_files' not in p.parts]
    movie = next((p for p in movies if p.stem == scene), movies[0] if len(movies)==1 else None)
    if not movie:
        raise RuntimeError('No MP4 produced. Check the selected scene and dependencies.')
    movie.rename(root/'video.mp4')
