---
title: Code and preview
description: Edit Python alongside a rendered scene.
---

![The trapezoidal rule with the project tree, editor, player and preview settings](./code.png)

## Preview a scene

1. Open **The trapezoidal rule** in Code. Select **Trapezoids** in the scene list.
2. In `area.py`, change a `run_time` value.
3. Select **ManimGX** or **Manim CE**, then press **Ctrl+Enter** to run the preview.

**Ctrl+Space** offers completions. **Live** runs again after you pause typing. Only enable it for trusted projects.

## Try a new file

```python
from manim import *

class Study(Scene):
    def construct(self):
        ball = Circle(color=BLUE).shift(LEFT)
        self.add(ball)
        self.play(ball.animate.shift(2 * RIGHT), run_time=2)
```

Switch to **Design** and move the circle. Open **Source** to see the updated position.

**Partial** means Design can represent only some of the scene. Use Code to preview the full Python result.
