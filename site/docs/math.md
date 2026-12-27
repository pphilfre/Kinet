---
title: Maths layers
description: Animate graphs and individual equation symbols.
---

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
