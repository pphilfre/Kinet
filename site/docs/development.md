---
title: Development
description: Run the Windows desktop workspace from source.
---

Use Windows x64 with Node 24, Rust MSVC, Visual Studio C++ build tools, WebView2, 7-Zip and uv. Run from this directory in PowerShell.

```powershell
npm ci
./runtime.ps1
npm test
python -m unittest discover -s tests -p import_scene.py
./src-tauri/runtime/python.exe tests/gx_render.py
npm run desktop
```

Close the app before running `npm run installer`. The installer is written to `src-tauri/target/release/bundle/nsis/`. The runtime preparation script downloads the CPython embeddable distribution and installs the requirements into the ignored runtime folder.

The browser development harness is optional. On Windows it uses the same embedded ManimGX runtime prepared by `runtime.ps1`. On other platforms install `requirements-gx.txt` in a Python 3.13 environment named `.gx`. Run `npm run dev` and then `node tests/desktop.mjs` with Chrome installed. Use KINET_PORT and KINET_URL to select a free port and matching URL. The harness uses a separate browser library and requires a .venv with requirements.txt for browser rendering. Run `node tests/translation.mjs` to verify two-way edits and `node tests/canvas.mjs` to exercise preview and rerendering. The older browser scripts refer to the previous interface.



Run `npm run docs:dev` for the Blume preview and `npm run docs:build` to generate the static site in `site/dist`.
