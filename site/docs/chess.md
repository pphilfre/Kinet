---
title: Annotate a chessboard
description: Combine plugin artwork with a timeline layer.
---

![The starting position rendered with ManimGX](./chess.png)

Install **manim-chessrender** in the active ManimGX environment. Create a Python file in Code and paste this scene.

```python
from manim import *
from manim_chessrender import ChessBoard

class Example(Scene):
    def construct(self):
        board = ChessBoard()
        board.initialize_board()
        self.add(board)
        self.wait(2)
```

Select **Example** and open **Design**. Wait for the pieces to appear. If you see a draft after capture stops, verify the active renderer under Plugins and check the Python log. The initialization call puts the pieces on the squares.

## Add an annotation

Turn **Motion paths** off. Add a circle, reduce its size and drag it onto e2. Turn paths on, move to frame 60 and drag the circle to e4. Render the scene to check the move. The two-second wait provides 120 timeline frames. Extend the wait in Python if the last key falls beyond the scene.

The annotation moves independently of the board. To move a piece according to chess rules, use the plugin’s Python methods.
