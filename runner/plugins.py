"""Manage isolated plugin environments without importing installed plugins."""

import importlib.metadata as metadata
import json
import re
import sys


def canonical(name):
    return re.sub(r"[-_.]+", "-", name).lower()


def inventory(folder=None):
    packages = {}
    for dist in metadata.distributions():
        name = dist.metadata.get("Name", "")
        if not name:
            continue
        deps = [r for r in dist.requires or [] if re.match(r"manim\b", r, re.I)]
        if (
            "manim" in name.lower()
            or deps
            or canonical(name) in ("chanim", "pip")
            or any("manim" in e.group for e in dist.entry_points)
        ):
            packages[canonical(name)] = dict(
                name=name, version=dist.version, requires=deps
            )
    if folder:
        for path in folder.glob("kinet-*.whl"):
            with zipfile.ZipFile(path) as wheel:
                info = wheel_metadata(wheel)
                name = info["Name"]
                if path == plugin_path(folder, name):
                    packages[canonical(name)] = dict(
                        name=name,
                        version=info["Version"],
                        legacy=True,
                        requires=info.get_all("Requires-Dist", []),
                        managed=True,
                    )
        manifest = folder / "active.json"
        if manifest.exists():
            active = json.loads(manifest.read_text())
            site = folder / active["directory"] / "Lib" / "site-packages"
            for d in metadata.distributions(path=[str(site)]):
                if canonical(d.name) in active["pins"]:
                    packages[canonical(d.name)] = dict(
                        name=d.name,
                        version=d.version,
                        requires=d.requires or [],
                        disabled=canonical(d.name) in active.get("disabled", []),
                        managed=True,
                    )
    return dict(python=sys.version.split()[0], packages=packages)


def catalogue():
    import urllib.request

    base = "https://www.manim.community/page-data/"

    def read(path):
        with urllib.request.urlopen(base + path, timeout=10) as response:
            return json.loads(response.read(2000000))

    for query in read("plugin/page-data.json")["staticQueryHashes"]:
        if not str(query).isdigit():
            continue
        data = read("sq/d/" + str(query) + ".json")["data"]
        nodes = data.get("allContentJson", {}).get("nodes", [])
        if nodes:
            return [
                {
                    key: str(n["info"].get(key) or "")
                    for key in ("name", "version", "author", "summary")
                }
                for n in nodes
                if re.fullmatch(r"[\w.-]+", n["info"]["name"], re.ASCII)
            ]
    raise ValueError("Manim Community catalogue format changed")


import email
import hashlib
import io
import zipfile
from pathlib import Path


# Older releases loaded single pure Python wheels directly.
def plugin_path(folder, package):
    key = canonical(package)
    if not re.fullmatch("[a-z0-9]+(-[a-z0-9]+)*", key):
        raise ValueError("Invalid package name")
    return Path(folder) / ("kinet-" + key + ".whl")


def wheel_metadata(wheel):
    metadata_files = [p for p in wheel.namelist() if p.endswith(".dist-info/METADATA")]
    if (
        len(metadata_files) != 1
        or wheel.getinfo(metadata_files[0]).file_size > 2_000_000
    ):
        raise ValueError("Invalid wheel metadata")
    info = email.message_from_bytes(wheel.read(metadata_files[0]))
    return info


def validate_wheel(data, package, version, digest):
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError("PyPI digest did not match the downloaded wheel")
    with zipfile.ZipFile(io.BytesIO(data)) as wheel:
        info = wheel_metadata(wheel)
        if canonical(info["Name"]) != canonical(package) or info["Version"] != version:
            raise ValueError("Wheel metadata does not match the requested package")
        if any(
            ".data/" in p or p.endswith((".pth", ".pyd", ".so"))
            for p in wheel.namelist()
        ):
            raise ValueError("This package needs a separate Python environment")
        return info.get_all("Requires-Dist", [])


def adapt_plugins(site, installed, gx):
    """Only adjust known releases inside the unpublished plugin directory."""
    if installed.get("manim-automata") == "0.2.14":
        # Upstream imports an unused Unix-only terminal function on Windows.
        path = site / "manim_automata" / "mobjects" / "manim_transition.py"
        path.write_text(
            path.read_text(encoding="utf8").replace("from curses import tparm", ""),
            encoding="utf8",
        )
    # Delay references to annotation-only symbols (List and TexSymbol).
    for package, version in (("manim-algorithm", "0.0.4"), ("chanim", "1.3")):
        if installed.get(package) != version:
            continue
        for source in (site / package.replace("-", "_")).rglob("*.py"):
            source.write_text(
                "from __future__ import annotations\n"
                + source.read_text(encoding="utf8"),
                encoding="utf8",
            )
    if gx and installed.get("manim-chemistry") == "0.5.1":
        # The 2D module uses OpenGLGroup for a parser annotation.
        chem = site / "manim_chemistry"
        init = chem / "__init__.py"
        init.write_text(
            "".join(
                line
                for line in init.read_text(encoding="utf8").splitlines(True)
                if not line.startswith(("from .threeD ", "from .orbitals "))
            ),
            encoding="utf8",
        )
        molecule = chem / "molecule" / "abstract_molecule.py"
        molecule.write_text(
            molecule.read_text(encoding="utf8").replace(
                "from manim.mobject.opengl.opengl_mobject import OpenGLGroup",
                "from manim import Group as OpenGLGroup",
            ),
            encoding="utf8",
        )
    astro = site / "manim_Astronomy"
    if installed.get("manim-astronomy") in ("0.0.3", "0.0.5"):
        for module in astro.glob("*.py"):
            code = module.read_text(encoding="utf8").replace(
                "from stellar_objects import", "from .stellar_objects import"
            )
            code = code.replace("        self.planet.shift(self.center)", "")
            code = code.replace("from vedo import Mesh", "").replace(
                "mesh = Mesh(", "from vedo import Mesh\n        mesh = Mesh("
            )
            if gx:
                # Tiny star particles do not need a sphere mesh per sample.
                code = code.replace(
                    "Dot3D(point=point, radius=self.size_of_particle",
                    "(Dot if self.size_of_particle <= 0.002 else Dot3D)(point=point, radius=self.size_of_particle",
                )
                code = code.replace(
                    "from manim.mobject.opengl.opengl_compatibility import ConvertToOpenGL",
                    "ConvertToOpenGL = type(ThreeDVMobject)",
                )
            module.write_text(code, encoding="utf8")


def package_modules(site, pins):
    modules = {}
    for d in metadata.distributions(path=[str(site)]):
        key = canonical(d.name)
        if key in pins:
            modules[key] = sorted(
                {
                    p.parts[0].removesuffix(".py")
                    for p in d.files or []
                    if p.parts
                    and p.parts[0].removesuffix(".py").isidentifier()
                    and (len(p.parts) > 1 or p.suffix == ".py")
                }
            )
    return modules


def manage(folder, action, name):
    import shutil
    from uuid import uuid4

    folder = Path(folder)
    package, _, version = name.partition("==")
    legacy = plugin_path(folder, package)
    key = canonical(package)
    manifest = folder / "active.json"
    old = json.loads(manifest.read_text()) if manifest.exists() else {}
    pins = old.get("pins", {})
    disabled = set(old.get("disabled", []))
    if action in ("enable", "disable"):
        if key not in pins:
            raise ValueError("Only managed plugins can be toggled")
        if not old.get("modules", {}).get(key):
            if not re.fullmatch("[a-f0-9]{32}", old.get("directory", "")):
                raise ValueError("Invalid plugin directory")
            old["modules"] = package_modules(
                folder / old["directory"] / "Lib" / "site-packages", pins
            )
        if not old["modules"].get(key):
            raise ValueError("This package has no switchable Python module.")
        (disabled.add if action == "disable" else disabled.discard)(key)
        old["disabled"] = sorted(disabled)
        tmp = folder / (uuid4().hex + ".json")
        tmp.write_text(json.dumps(old))
        tmp.replace(manifest)
        return ("Enabled " if action == "enable" else "Disabled ") + package
    if action == "remove":
        if key not in pins:
            legacy.unlink()
            return "Removed " + package
        del pins[key]
    elif action == "download" and re.fullmatch(r"[a-zA-Z0-9_.-]+", version):
        pins[key] = version
    else:
        raise ValueError("Choose an exact release")

    # Resolve the complete set together. Publish only a finished environment.
    stage = folder / uuid4().hex
    stage.mkdir()
    try:
        base = {
            canonical(d.name): d.version for d in metadata.distributions() if d.name
        }
        if "manimgx" in base and "manim" not in base:
            # GX supplies the manim import at render time. Keep CE out of GX.
            base["manim"] = "0.22.1"
            provider = stage / "manim-0.22.1.dist-info"
            provider.mkdir()
            (provider / "METADATA").write_text(
                "Metadata-Version: 2.1\nName: manim\nVersion: 0.22.1\n"
            )
            sys.path.insert(0, str(stage))
        constraints = stage / "constraints.txt"
        constraints.write_text("".join(f"{k}=={v}\n" for k, v in base.items()))
        extra = ["chess"] if "manim-chessrender" in pins else []
        if "manimgx" in base:
            if "manim-voiceover" in pins:
                extra.extend(["scipy", "audioop-lts"])
            if "manim-fonts" in pins:
                extra.append("manimpango")
        if pins:
            from pip._internal.cli.main import main as pip
        if pins and pip(
            [
                "--isolated",
                "install",
                "--no-input",
                "--disable-pip-version-check",
                "--only-binary=:all:",
                "--no-compile",
                "--no-warn-script-location",
                "--prefix",
                str(stage),
                "-c",
                str(constraints),
                *[f"{k}=={v}" for k, v in pins.items()],
                *extra,
            ]
        ):
            raise ValueError(
                "Could not resolve compatible wheels. Previous plugins unchanged."
            )
        site = stage / "Lib" / "site-packages"
        installed = {
            canonical(d.name): d.version
            for d in metadata.distributions(path=[str(site)])
        }
        if any(k not in installed for k in pins) or "manim" in installed:
            raise ValueError("Plugin conflicts with the bundled runtime")
        adapt_plugins(site, installed, "manimgx" in base)
        tmp = stage / "active.json"
        modules = package_modules(site, pins)
        tmp.write_text(
            json.dumps(
                dict(
                    directory=stage.name,
                    pins=pins,
                    modules=modules,
                    disabled=sorted(disabled.intersection(pins)),
                )
            )
        )
        tmp.replace(manifest)
    except BaseException:
        shutil.rmtree(stage, ignore_errors=True)
        raise
    legacy.unlink(missing_ok=True)
    if re.fullmatch("[a-f0-9]{32}", old.get("directory", "")):
        shutil.rmtree(folder / old["directory"], ignore_errors=True)
    return ("Removed " if action == "remove" else "Installed ") + name


if __name__ == "__main__":
    action = sys.argv[1] if len(sys.argv) > 1 else "inventory"
    if action == "catalogue":
        print(json.dumps(catalogue()))
    elif action == "inventory":
        folder = Path(sys.argv[2]) if len(sys.argv) > 2 else None
        print(json.dumps(inventory(folder)))
    else:
        print(manage(sys.argv[2], action, sys.argv[3]))
