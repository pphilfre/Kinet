import hashlib
import io
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch
from runner import plugins


class PluginLibrary(unittest.TestCase):
    def test_portable_inventory_without_execution(self):
        data = io.BytesIO()
        with zipfile.ZipFile(data, "w") as wheel:
            wheel.writestr(
                "science/__init__.py", "raise AssertionError('unexpected import')"
            )
            wheel.writestr(
                "science-1.0.dist-info/METADATA",
                "Name: science\nVersion: 1.0\nRequires-Dist: manim>=0.19\n",
            )
        blob = data.getvalue()
        digest = hashlib.sha256(blob).hexdigest()
        self.assertEqual(
            plugins.validate_wheel(blob, "science", "1.0", digest), ["manim>=0.19"]
        )
        with self.assertRaises(ValueError):
            plugins.validate_wheel(blob, "science", "1.0", "wrong")
        with tempfile.TemporaryDirectory() as folder:
            path = plugins.plugin_path(folder, "Science")
            path.write_bytes(blob)
            package = plugins.inventory(Path(folder))["packages"]["science"]
            self.assertEqual(package["version"], "1.0")
            self.assertTrue(package["managed"])
            plugins.manage(folder, "remove", "Science")
            self.assertFalse(path.exists())

    def test_normalization(self):
        self.assertEqual(
            plugins.canonical("manim-CAD_Drawing.Utils"), "manim-cad-drawing-utils"
        )
        with self.assertRaises(ValueError):
            plugins.plugin_path(".", "../test")

    def test_astronomy_compatibility_is_version_scoped(self):
        with tempfile.TemporaryDirectory() as folder:
            site = Path(folder)
            package = site / "manim_Astronomy"
            package.mkdir()
            init = package / "__init__.py"
            init.write_text("from stellar_objects import *")
            module = package / "stellar_objects.py"
            module.write_text(
                "from manim.mobject.opengl.opengl_compatibility import ConvertToOpenGL\n"
                "from vedo import Mesh\n"
                "class Scope:\n"
                "    def setup(self):\n"
                "        mesh = Mesh('example.obj')\n"
            )
            plugins.adapt_plugins(site, {"manim-astronomy": "0.0.4"}, True)
            self.assertEqual(init.read_text(), "from stellar_objects import *")
            plugins.adapt_plugins(site, {"manim-astronomy": "0.0.3"}, True)
            self.assertEqual(init.read_text(), "from .stellar_objects import *")
            code = module.read_text()
            self.assertNotIn("opengl_compatibility", code)
            self.assertIn("        from vedo import Mesh", code)
            compile(code, str(module), "exec")

    def test_managed_inventory_and_last_removal(self):
        import json

        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            stage = root / ("a" * 32)
            site = stage / "Lib" / "site-packages"
            for name in ("science", "dependency"):
                dist = site / (name + "-1.0.dist-info")
                dist.mkdir(parents=True)
                (dist / "METADATA").write_text(f"Name: {name}\nVersion: 1.0\n")
            manifest = root / "active.json"
            manifest.write_text(
                json.dumps({"directory": stage.name, "pins": {"science": "1.0"}})
            )
            packages = plugins.inventory(root)["packages"]
            self.assertTrue(packages["science"]["managed"])
            self.assertNotIn("dependency", packages)
            with self.assertRaises(ValueError):
                plugins.manage(root, "download", "other==--invalid/option")
            self.assertEqual(json.loads(manifest.read_text())["directory"], stage.name)
            plugins.manage(root, "remove", "science")
            self.assertEqual(json.loads(manifest.read_text())["pins"], {})
            self.assertFalse(stage.exists())

    def test_toggle_existing_install_without_reinstalling(self):
        import json

        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            stage = root / ("b" * 32)
            site = stage / "Lib" / "site-packages"
            dist = site / "science-1.0.dist-info"
            dist.mkdir(parents=True)
            (dist / "METADATA").write_text("Name: science\nVersion: 1.0\n")
            (site / "science_tools").mkdir()
            (site / "science_tools" / "__init__.py").touch()
            (dist / "RECORD").write_text("science_tools/__init__.py,,\n")
            manifest = root / "active.json"
            manifest.write_text(
                json.dumps({"directory": stage.name, "pins": {"science": "1.0"}})
            )
            plugins.manage(root, "disable", "science")
            data = json.loads(manifest.read_text())
            self.assertEqual(data["modules"]["science"], ["science_tools"])
            self.assertEqual(data["disabled"], ["science"])
            self.assertTrue(plugins.inventory(root)["packages"]["science"]["disabled"])
            plugins.manage(root, "enable", "science")
            self.assertEqual(json.loads(manifest.read_text())["disabled"], [])
            self.assertTrue(dist.exists())
            with self.assertRaises(ValueError):
                plugins.manage(root, "disable", "numpy")

