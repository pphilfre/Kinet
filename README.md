# Kinet

[![Windows build](https://github.com/pphilfre/Kinet/actions/workflows/build.yml/badge.svg)](https://github.com/pphilfre/Kinet/actions/workflows/build.yml)
[![Documentation](https://github.com/pphilfre/Kinet/actions/workflows/pages.yml/badge.svg)](https://pphilfre.github.io/Kinet/)

**Animate Python scenes on a visual timeline.** Drag a chessboard, keyframe a graph or rearrange an equation, then open the same scene in Python.

[Documentation](https://pphilfre.github.io/Kinet/) · [Windows builds](https://github.com/pphilfre/Kinet/actions/workflows/build.yml) · [Report a bug](https://github.com/pphilfre/Kinet/issues)

![A chess position rendered by Kinet with manim-chessrender](site/docs/chess.png)

## Quick start

1. Open the latest successful Windows build while signed into GitHub. Download **Kinet-Windows-x64** under Artifacts, extract it and run the setup executable.
2. Open **Orbit study** and switch to **Design**. Select a layer and enable **Motion paths**.
3. Scrub to frame 60, move the object and play from the beginning. Open **Source** to inspect the change.
4. Render the scene before exporting. Python and installed plugins run locally with your permissions. Only open trusted code in Design.

## Windows desktop

Kinet is a local Tauri 2 desktop editor for ManimGX and Manim Community. The x64 installer includes the Python 3.13 ManimGX runtime, the Python 3.12 Community runtime, WebView2, FFmpeg, TinyTeX and dvisvgm. No account, server or terminal is needed to use the installed app.

## Updating

Close Kinet and run the 2.3 setup EXE. Keep the existing app data if prompted. The app ID and workspace location stay the same. Starting with 2.1, choose **Settings → Updates → Install bundle update** and select a trusted Kinet setup EXE to replace the application and its runtime together. Updates are supplied as local installers. There is no online release feed.

## Plugins

Open **Plugins** from Design or the puzzle icon in the Code project pane. Choose ManimGX or CE to browse that environment. Select a package to read its release description before installing. Kinet retrieves public metadata from PyPI without a key. Images may load from third-party hosts. Installation downloads compatible wheels and dependencies. Only install plugins you trust.

Choose **ManimGX** or **Manim CE** beside the preview button to switch renderers. In Plugins, **Active renderer** identifies the current environment. **Use for renders** switches to the environment you are browsing. The gear menu lets you choose a custom Python interpreter. GX and CE have separate installations. For example, use CE for Slides. GX supports Chemistry 2D diagrams with plain labels. OpenGL-specific classes and styled formulas require CE. Voiceover services may require additional tools, credentials or paid accounts.

Under **Installed**, use the power button to disable or enable a managed plugin for subsequent renders. Disabling keeps its files and dependencies. **Remove** rebuilds the remaining environment and can require network access. Older standalone wheels have a **Repair** action to resolve their dependencies. Custom Python environments are managed through pip and do not offer per-plugin switches.

### Designing a Python plugin scene

Select the file and scene in Code, then open **Design**. Kinet reads numeric and hex color literals in the Python scene and groups the available controls by constructor or function. Press Enter or leave a field to update the source. Escape cancels the change. Use **Run preview** to render or enable **Live** for automatic previews. A previous render may stay visible until the new one is ready.

For ManimML, expand the network or layer names to change spacing, map counts, filter sizes or node counts. **Play → Run time (s)** overrides the duration of the entire animation. Leave it on Auto to use the plugin timing. This view edits Python arguments directly. In Design, select plugin objects in **Objects** or on the artboard. Design captures named objects automatically using the selected renderer. If you require confirmation before running Python, use **Render objects** to approve capture. Turn **Motion paths** on to record changes at the playhead or off to adjust every pose. Add shapes and text with the toolbar. Kinet stores these layers in the scene and uses the existing animation clock.

While capture runs, the artboard shows a draft or the last image. Refresh objects when you change imported assets. Captures include visible pixels inside the frame. Use **Render** to check animation, lighting, connections and other dynamic effects. Plugin-controlled playback can override object updaters. Edit dynamically created layers and plugin structure in Code.

## Start a project

- Open **Orbit study** for a visual animation or **The trapezoidal rule** for a Python project with a sample video. The first launch creates seven editable examples. Use the three-dot menu to duplicate an example before changing it.
- Choose **New project** for a blank motion scene. The adjacent arrow offers Python projects. **Import project** reads a Kinet source ZIP. Transfer older browser or cloud work by exporting a source ZIP from the old app first. There is no automatic sync or migration.
- Click the Kinet logo to return to Projects. Search, filter, star, archive or restore projects. Archive keeps the data on disk. **Preferences** controls startup, editor size, new scene defaults and output settings.

## Studio

**Studio and Code edit the same Python file.** Choose the class in Code, then open Studio. Choose **Source** to edit Python beside the canvas. Try this scene in a new Python project.

```python
import manimgx as m

class Study(m.Scene):
    def construct(self):
        ball = m.Circle(color=m.BLUE).shift(m.LEFT)
        self.add(ball)
        self.play(ball.animate.shift(2*m.RIGHT), run_time=2)
```

With **Motion paths** off, change X to 730. The source now places the circle one unit to the right of centre. Change its position in Python and pause typing to see the new pose. With **Motion paths** on, edit the last key to change the animation endpoint. Select a different class using the Scene menu. Add a separate scene with the plus beside Scenes.

Studio reads Python syntax without executing project code. It understands common constructors, constant expressions, positions, groups, play calls and waits. During a syntax error in Source, the canvas keeps its last valid state and prevents visual edits until the code is readable. A partial status identifies unsupported constructs. Use Code to run these scenes. Studio refuses edits that would replace unsupported statements.

### Tracker-driven scenes

Try the Python in [the Fourier example](tests/fixtures/fourier.py). Studio opens partway through the first tracker animation so the construction is visible. Scrub to frame 466 or press Space. Open **Source** and change `N = 7` to `N = 3`. The number of wheels and the shape of the wave change together. Adjust **N**, **scale**, the colours or **Duration (s)** under **Python parameters** to edit the same values in Python.

Use **origin X** and **origin Y** to move the wheel chain and its attached endpoint together. Dragging a single layer transforms just that callback. Studio puts the transform inside `always_redraw` so it survives the next frame. For these scenes, transforms affect every pose. Edit layer structure, helper logic and tracker keyframes in Python.

The importer translates supported local functions, bounded ranges, arithmetic, vector operations, trigonometry, sampled curves, and `ValueTracker` animations into drawing instructions for the canvas. The draft approximates entrances and type metrics. Use **Render canvas** to check the final Manim output.

For straightforward edits Kinet patches the relevant constructor and animation calls. For a structural edit such as adding a layer, it writes a timeline into the selected class and retains the old method as `_kinet_original_construct`. The old method is inactive. Edit the live `DATA` dictionary in `construct` using Python literals. Each key contains a frame at 60 fps, position on the 1280 × 720 artboard, width, clockwise angle in degrees, opacity in percent and outgoing easing. A change to that dictionary updates the canvas. Kinet rebuilds derived geometry when rendering. The marked renderer is generated code. Custom edits inside that block disable automatic regeneration to preserve your changes. Earlier unmodified Kinet scenes upgrade when you edit them.

Shift-click layers in the sidebar and press Ctrl+G to group. Select a group header and Shift-click another layer to nest them in a new group. Double-click the group header to rename it. Click a layer row to edit a child, or the group heading to transform all members. Ctrl+Shift+G dissolves the selected group. The active object serves as the pivot. Group motion is stored on the child tracks.

Scroll over the canvas to zoom around the pointer. Ctrl+wheel elsewhere changes interface scale. Ctrl+0 resets the interface. Use **Settings → Appearance** for light and dark modes.

Use the toolbar or Assets to add objects. Drag to move, use the square handle to resize and the round handle to rotate. **Object** applies transform changes across poses. **Motion** records changes at the playhead on a 60 fps timeline. Press Space to play, the arrow keys to step, K to toggle a key, and Ctrl+Z or Ctrl+Shift+Z to undo or redo. Drag diamonds to retime. Drag a selection and use Ctrl+C and Ctrl+V to copy keys.

**Preview** uses the renderer in Settings → Rendering. The default **ManimGX · Rust GPU** path compiles each frame to native records and passes them directly to the Rust player and encoder. **ManimGX · Pre-record** evaluates the approved scene once and compiles all frames to a binary take before the Rust player draws the first frame. This mode uses FFmpeg to encode the replay and needs more time and memory for long scenes. Both modes use native scene instructions without generating Rust source files. Top-level `manim` imports are supported by the ManimGX runner. Select Manim Community for CE-specific modules or if a compatible GPU is unavailable. Kinet automatically uses Community for files with tagged LaTeX equation parts. The first click arms the button for 4.5 seconds. Click again to run. **Settings → Python** controls confirmation. Live mode automatically renders subsequent edits once enabled.

The canvas approximates text, formulas and shapes while editing. For scenes without redraw callbacks, Play starts the Manim renderer when no rendered preview is available. The first two keys set the duration of an entrance. Use **Save clip** or **Add preview** to preserve a render. Otherwise the next successful render across the app clears prior unsaved preview directories marked by 2.1. Older render folders stay untouched.

## Code and Export

Code combines the file tree, scene navigation, Python editor and player. The status bar shows the selected scene and any translation errors. Use Ctrl+Space for completions and Ctrl+Enter to preview. Live runs again after typing pauses.

**Run only trusted Python.** Review all project files before approving a render. Python runs with your Windows user's file and network permissions. It is not sandboxed. Cancel in Code to stop the active job. Closing the desktop app stops a running render.

In Export, choose a scene, resolution and frame rate and select **Save clip**. Add saved clips to the sequence with the plus beside each clip. Reorder by dragging and play the sequence to review. Trim makes a separate clip. Set the sequence output resolution and frame rate, then select **Export sequence** and choose a destination for the H.264 MP4. Low-resolution inputs are upscaled if needed.

## Storage and backup

Open **Workspace folder** from Projects. Kinet creates `%LOCALAPPDATA%\studio.kinet.desktop` automatically. Projects holds one JSON file per project. Renders holds the source snapshots, logs, media and MP4 files. Render folders can grow large. Removing a render folder breaks references to that clip. WebView2 stores preferences, clip indexing and sequence order in its local profile.

Use **Save source ZIP** in the project menu for a portable backup of Python and embedded motion data. It excludes videos, clip metadata and sequence order. Save important MP4s separately. Back up the whole workspace with Kinet closed before resetting app data.

## Development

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

### Maths layers

Open **Studio → Insert → Mathematics**. Choose **Equation** for common LaTeX without dollar signs, **Vector** for Cartesian components, **Axes** for a centred coordinate system, or **Graph** for a function on those axes. Choose **Symbols** to compose an equation with MathLive. Graphs have separate line and area colours. Confirm inspector edits with Enter. KaTeX previews equations and Manim MathTex renders them using bundled TinyTeX.

Graphs accept explicit multiplication, powers, x, pi, e, sin, cos, tan, log, exp, sqrt and abs. For example, try sin(2*x) or x^2/4. Axis limits are symmetric values from 1 to 20. The curve uses 257 samples, so narrow features can be missed. With **Motion paths** on, set Draw % to 0, advance the playhead, then set it to 100. Position, width, rotation and opacity can be keyed on all four objects. In **Motion**, edits to equations, functions, ranges, vectors or data create maths keys. **Next step** copies the current maths state one second ahead. Drag the outlined diamonds to retime them. **Object** applies an edited property to all steps. Colour is layer-wide.

- Drop a .tex or .txt file onto the canvas, with one LaTeX expression per line. Matching top-level terms move between steps. Use **Parts** to match nested symbols.
- Drop a CSV on the canvas with an optional x,y1,y2 header, one point per row and one Y column per step. Use 2–512 rows, up to 40 steps and values within ±20. Drag a point or the tip of a vector to key its coordinates.
- Drop on an existing maths track to start at that frame. Use one function per line for a Graph, or one x,y pair per line for Axes and Vector. Drops on occupied frames replace those maths values. Undo reverses the entire drop.
- The browser interpolates sampled curves and translates the same data into standalone Python for Manim. In between formula keys the inspector shows the outgoing expression. A different function at that frame starts a new transition. Easing is taken from the outgoing maths key.

### Equation parts and Python

Select an equation, then **Parts**. Drag any visible symbol, including a numerator, denominator, exponent or subscript. Shift-click to select several, or select a whole group in the inspector. Scale, fade or replace a selection. Position, scale and opacity animate between keys. Symbols are matched by text and occurrence order across rewrites. Decorated commands such as \text and \vec are single units. KaTeX and Manim have slightly different glyph metrics.

Try `\frac{2^{3}}{2}=4` and click **Simplify** twice. Each click creates a new step one second later. This button appears for supported integer fractions, integer powers in numeric numerators, integer addition/subtraction and simple like terms. For other algebra, use **Next step**, then replace symbols or type the next expression. Kinet does not verify the mathematical equivalence of manual rewrites.

**Source** opens a pane alongside Motion. Drag its Python objects onto the canvas or edit an expression using the constructor forms shown in the palette. Apply changes at the current frame. The source pane edits the full file and Copy copies the full source. In Code, drag snippets onto lines in a handwritten scene. Running a render and returning to Motion keeps the job running.

