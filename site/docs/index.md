---
title: Start with Kinet
description: Install Kinet and keyframe your first Manim scene.
---

1. Open the latest successful Windows build while signed into GitHub. Download **Kinet-Windows-x64** under Artifacts, extract it and run the setup executable.
2. Open **Orbit study** and switch to **Design**. Select a layer and enable **Motion paths**.
3. Scrub to frame 60, move the object and play from the beginning. Open **Source** to inspect the change.
4. Render the scene before exporting. Python and installed plugins run locally with your permissions. Only open trusted code in Design.

Kinet is a local Tauri 2 desktop editor for ManimGX and Manim Community. The x64 installer includes the Python 3.13 ManimGX runtime, the Python 3.12 Community runtime, WebView2, FFmpeg, TinyTeX and dvisvgm. No account, server or terminal is needed to use the installed app.

## Updating

Close Kinet and run the 2.3 setup EXE. Keep the existing app data if prompted. The app ID and workspace location stay the same. Starting with 2.1, choose **Settings → Updates → Install bundle update** and select a trusted Kinet setup EXE to replace the application and its runtime together. Updates are supplied as local installers. There is no online release feed.

## Choose a workflow

- [Edit a scene](/design) to move objects and control timing.
- [Build a chess example](/chess) to combine a Python plugin with a new layer.
- [Configure plugins](/plugins) to switch between GX and Community.
- [Work with equations](/math) to animate symbols or plot a function.
- [Render and back up a project](/export) before sharing your work.

[Source on GitHub](https://github.com/pphilfre/Kinet)
