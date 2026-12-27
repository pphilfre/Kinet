import type { Work } from "./model";
import { compile, layer } from "./motion";
const lesson = (name: string, scene: string, body: string): Work => ({
  name,
  files: [
    {
      id: scene,
      path: scene + ".py",
      source: `from manim import *
import numpy as np

class ${scene}(Scene):
    def construct(self):
        self.camera.background_color = "#0d1220"
        ${body}
        self.wait(2)
`,
    },
  ],
});
const wave = layer("Graph", "#a995ff", 640, 360, 1030);
wave.name = "Harmonics";
wave.math = { horizontal: 7, vertical: 2, formula: "sin(x)" };
wave.keys = [1, 3, 5, 7, 9].map((n, i) => ({
  ...wave.keys[0],
  frame: i * 90,
  math: {
    ...wave.math,
    formula: Array.from(
      { length: i + 1 },
      (_, j) => "sin(" + (2 * j + 1) + "*x)/" + (2 * j + 1),
    ).join("+"),
  },
}));
export const lessons: Record<string, Work> = {
  fourier: {
    name: "Fourier series",
    files: [
      {
        id: "motion",
        path: "harmonics.py",
        source: compile({ end: 420, bg: "#0d1220", layers: [wave] }),
      },
    ],
  },
  fields: lesson(
    "Vector fields",
    "VectorFieldStudy",
    String.raw`field = ArrowVectorField(
            lambda p: np.array([-p[1], p[0], 0]),
            x_range=[-3,3,0.65], y_range=[-3,3,0.65],
            colors=[TEAL, BLUE, PURPLE]
        ).shift(LEFT*2)
        label = MathTex(r"F(x,y)=(-y,x)").shift(RIGHT*3.5)
        self.play(LaggedStartMap(GrowArrow, field), Write(label), run_time=4)`,
  ),
  euler: lesson(
    "Euler’s method",
    "EulerStudy",
    `axes = Axes(x_range=[0,5], y_range=[0,4], tips=False)
        curve = axes.plot(lambda x: 3*np.exp(-x), color=BLUE)
        points = [axes.c2p(i/2, 3*0.5**i) for i in range(11)]
        approx = VMobject(color=YELLOW).set_points_as_corners(points)
        dots = VGroup(*[Dot(p, color=TEAL) for p in points])
        self.add(axes, curve)
        self.play(Create(approx), Create(dots), run_time=4)`,
  ),
  arc: lesson(
    "Projectile motion",
    "Projectile",
    `axes = Axes(x_range=[0,8], y_range=[0,5])
        path = axes.plot(lambda x: x*(8-x)/4, color=YELLOW)
        dot = Dot(axes.c2p(0,0), color=ORANGE)
        self.add(axes)
        self.play(Create(path), MoveAlongPath(dot,path), run_time=4, rate_func=linear)`,
  ),
  complex: lesson(
    "Complex rotations",
    "RotationStudy",
    String.raw`plane = ComplexPlane()
        ring = Circle(radius=2.5, color=BLUE)
        arrow = Arrow(ORIGIN, 2.5*RIGHT, buff=0, color=TEAL)
        self.add(plane,ring,arrow)
        self.play(Rotate(arrow,TAU,about_point=ORIGIN),run_time=5,rate_func=linear)`,
  ),
};
