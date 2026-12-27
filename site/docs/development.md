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

## Package the app

Close Kinet and run `npm run installer`. Find the Windows setup file in `src-tauri/target/release/bundle/nsis/`.

## Run the documentation

Use `npm run docs:dev` to preview Blume. Run `npm run docs:build` to build `site/dist`. GitHub Pages publishes the site from main.
