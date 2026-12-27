from manim import *
from graphs import area_axes, strips, error_plot


class Trapezoids(Scene):
    def construct(self):
        # Approximate the area under e^x
        axes = area_axes()
        curve = axes.plot(np.exp, [0, 1], color=YELLOW)
        label = MathTex(r"f(x) = e^x", color=YELLOW)
        label.next_to(axes.c2p(0.82, 2.5), UP)

        self.play(Create(axes), run_time=1.5)
        self.play(Create(curve), Write(label), run_time=2)

        # Split each trapezoid in two
        four = strips(axes, 4)
        eight = strips(axes, 8)
        self.play(LaggedStartMap(FadeIn, four,
                                 lag_ratio=0.18), run_time=2)
        self.wait(3)
        self.play(ReplacementTransform(four, eight),
                  run_time=2)
        self.wait(4)

        # Compare absolute errors
        self.play(FadeOut(*self.mobjects))
        error_plot(self)
        self.wait(4)

