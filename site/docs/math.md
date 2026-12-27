---
title: Graphs and equations
description: Build up a function or animate symbols in a formula.
---

![Fourier series with function steps and graph keyframes](./math.png)

## Change a graph

1. Open **Fourier series**. Select **Harmonics** and turn on **Motion paths**.
2. Choose the first step and edit the function. Try `sin(2*x)`.
3. Choose **Next step** and enter `sin(2*x)+sin(4*x)/2`. Scrub between the diamonds.

## Move one symbol

Add **LaTeX**, enter `\frac{2^{3}}{2}=4` and select **Parts**. Drag a symbol or Shift-click several. Use **Simplify** to create a supported algebra step. Check the result when rewriting expressions by hand.

## Import data

| Drop on the canvas | Format |
|---|---|
| TeX or text | One expression per line |
| CSV | One point per row, with an optional `x,y1,y2` header |

CSV supports 2–512 rows, up to 40 steps and values between −20 and 20.
