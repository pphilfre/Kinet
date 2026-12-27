
from manim import *
import numpy as np

class Motion(Scene):
    def construct(self):
        self.camera.background_color = "#0d1220"

        PURPLE = "#a995ff"
        CYAN = "#55e6d9"
        MUTED = "#475569"

        N = 7
        time = ValueTracker(0)
        origin = np.array([-3.8, 0, 0])
        scale = 1.4

        title = Text(
            "Fourier Series",
            font_size=42,
            weight=BOLD
        ).to_edge(UP)

        subtitle = Text(
            "Constructing a square wave from sine waves",
            font_size=22,
            color=GREY_B
        ).next_to(title, DOWN)

        equation = MathTex(
            r"f(t)=\frac{4}{\pi}"
            r"\sum_{n=0}^{\infty}"
            r"\frac{\sin((2n+1)t)}{2n+1}",
            color=PURPLE
        ).scale(0.85).to_edge(DOWN)

        def positions(t):
            points = [origin.copy()]

            for i in range(N):
                k = 2*i + 1
                r = scale * 4 / (PI*k)

                vector = r * np.array([
                    np.cos(k*t),
                    np.sin(k*t),
                    0
                ])

                points.append(points[-1] + vector)

            return points

        def epicycles():
            points = positions(time.get_value())
            group = VGroup()

            for i in range(N):
                radius = scale * 4 / (PI*(2*i+1))

                circle = Circle(
                    radius=radius,
                    color=MUTED,
                    stroke_width=1.5
                ).move_to(points[i])

                vector = Line(
                    points[i],
                    points[i+1],
                    color=PURPLE,
                    stroke_width=2.5
                )

                dot = Dot(
                    points[i+1],
                    radius=0.035,
                    color=WHITE
                )

                group.add(circle, vector, dot)

            return group

        wheels = always_redraw(epicycles)

        axes = VGroup(
            Line(
                [-0.8, 0, 0],
                [6.5, 0, 0],
                color=MUTED
            ),
            Line(
                [-0.8, -2.1, 0],
                [-0.8, 2.1, 0],
                color=MUTED
            )
        )

        def waveform():
            t = time.get_value()

            samples = np.linspace(
                0, min(t, TAU), 400
            )

            points = []

            for s in samples:
                y = sum(
                    scale * 4 / (PI*k)
                    * np.sin(k*(t-s))
                    for k in range(1, 2*N, 2)
                )

                points.append([
                    -0.8 + s * 1.1,
                    y,
                    0
                ])

            return VMobject(
                color=CYAN,
                stroke_width=3
            ).set_points_as_corners(points)

        wave = always_redraw(waveform)

        connector = always_redraw(
            lambda: DashedLine(
                positions(time.get_value())[-1],
                [
                    -0.8,
                    positions(time.get_value())[-1][1],
                    0
                ],
                color=CYAN,
                stroke_width=1.5,
                dash_length=0.08
            )
        )

        endpoint = always_redraw(
            lambda: Dot(
                positions(time.get_value())[-1],
                color=CYAN,
                radius=0.065
            )
        )

        self.play(
            FadeIn(title, shift=DOWN*0.2),
            FadeIn(subtitle),
            run_time=1.2
        )

        self.play(
            Create(axes),
            FadeIn(wheels),
            Write(equation),
            run_time=1.5
        )

        self.add(wave, connector, endpoint)

        self.play(
            time.animate.set_value(2*TAU),
            run_time=16,
            rate_func=linear
        )

        self.wait(2)
