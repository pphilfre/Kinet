---
title: Design and keyframes
description: Edit Python scenes from the artboard.
---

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

Try the Python in [the Fourier example](https://github.com/pphilfre/Kinet/blob/main/tests/fixtures/fourier.py). Studio opens partway through the first tracker animation so the construction is visible. Scrub to frame 466 or press Space. Open **Source** and change `N = 7` to `N = 3`. The number of wheels and the shape of the wave change together. Adjust **N**, **scale**, the colours or **Duration (s)** under **Python parameters** to edit the same values in Python.

Use **origin X** and **origin Y** to move the wheel chain and its attached endpoint together. Dragging a single layer transforms just that callback. Studio puts the transform inside `always_redraw` so it survives the next frame. For these scenes, transforms affect every pose. Edit layer structure, helper logic and tracker keyframes in Python.

The importer translates supported local functions, bounded ranges, arithmetic, vector operations, trigonometry, sampled curves, and `ValueTracker` animations into drawing instructions for the canvas. The draft approximates entrances and type metrics. Use **Render canvas** to check the final Manim output.

For straightforward edits Kinet patches the relevant constructor and animation calls. For a structural edit such as adding a layer, it writes a timeline into the selected class and retains the old method as `_kinet_original_construct`. The old method is inactive. Edit the live `DATA` dictionary in `construct` using Python literals. Each key contains a frame at 60 fps, position on the 1280 × 720 artboard, width, clockwise angle in degrees, opacity in percent and outgoing easing. A change to that dictionary updates the canvas. Kinet rebuilds derived geometry when rendering. The marked renderer is generated code. Custom edits inside that block disable automatic regeneration to preserve your changes. Earlier unmodified Kinet scenes upgrade when you edit them.

Shift-click layers in the sidebar and press Ctrl+G to group. Select a group header and Shift-click another layer to nest them in a new group. Double-click the group header to rename it. Click a layer row to edit a child, or the group heading to transform all members. Ctrl+Shift+G dissolves the selected group. The active object serves as the pivot. Group motion is stored on the child tracks.

Scroll over the canvas to zoom around the pointer. Ctrl+wheel elsewhere changes interface scale. Ctrl+0 resets the interface. Use **Settings → Appearance** for light and dark modes.

Use the toolbar or Assets to add objects. Drag to move, use the square handle to resize and the round handle to rotate. **Object** applies transform changes across poses. **Motion** records changes at the playhead on a 60 fps timeline. Press Space to play, the arrow keys to step, K to toggle a key, and Ctrl+Z or Ctrl+Shift+Z to undo or redo. Drag diamonds to retime. Drag a selection and use Ctrl+C and Ctrl+V to copy keys.

**Preview** uses the renderer in Settings → Rendering. The default **ManimGX · Rust GPU** path compiles each frame to native records and passes them directly to the Rust player and encoder. **ManimGX · Pre-record** evaluates the approved scene once and compiles all frames to a binary take before the Rust player draws the first frame. This mode uses FFmpeg to encode the replay and needs more time and memory for long scenes. Both modes use native scene instructions without generating Rust source files. Top-level `manim` imports are supported by the ManimGX runner. Select Manim Community for CE-specific modules or if a compatible GPU is unavailable. Kinet automatically uses Community for files with tagged LaTeX equation parts. The first click arms the button for 4.5 seconds. Click again to run. **Settings → Python** controls confirmation. Live mode automatically renders subsequent edits once enabled.

The canvas approximates text, formulas and shapes while editing. For scenes without redraw callbacks, Play starts the Manim renderer when no rendered preview is available. The first two keys set the duration of an entrance. Use **Save clip** or **Add preview** to preserve a render. Otherwise the next successful render across the app clears prior unsaved preview directories marked by 2.1. Older render folders stay untouched.
