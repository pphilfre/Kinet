from manim import *


class Orbit(Scene):
    def construct(self):
        circle = Circle(radius=2.4, color=BLUE_B)
        point = Dot(circle.get_start(), color=YELLOW)
        radius = always_redraw(
            lambda: Line(ORIGIN, point.get_center(), color=TEAL_A)
        )
        self.play(Create(circle))
        self.add(radius, point)
        self.play(MoveAlongPath(point, circle),
                  run_time=4, rate_func=linear)
        self.wait()

