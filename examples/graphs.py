from manim import *


def area_axes():
    axes = Axes(
        x_range=[0, 1.15, 0.25],
        y_range=[0, 3.3, 1],
        x_length=6.8, y_length=5.3,
        axis_config={"stroke_width": 2, "include_ticks": True},
    ).to_edge(LEFT, buff=1)
    axes.add_coordinates([0.25, 0.5, 0.75, 1], [1, 2, 3])
    return axes


def estimate(n):
    heights = np.exp(np.linspace(0, 1, n + 1))
    return (heights[:-1] + heights[1:]).sum() / (2 * n)


def strips(axes, n):
    group = VGroup()
    for j, color in enumerate(color_gradient([BLUE_D, TEAL_C], n)):
        a, b = j / n, (j + 1) / n
        group.add(Polygon(
            axes.c2p(a, 0), axes.c2p(a, np.exp(a)),
            axes.c2p(b, np.exp(b)), axes.c2p(b, 0),
            stroke_color=color, stroke_width=2,
            fill_color=color, fill_opacity=0.6,
        ).set_z_index(-1))
    info = VGroup(
        MathTex(r"\int_0^1 e^x\,dx", font_size=72),
        MathTex(f"n = {n}", color=TEAL_A),
        MathTex(r"T_{" + str(n) + r"} \approx " + f"{estimate(n):.6f}",
                font_size=40, color=BLUE_B),
    ).arrange(DOWN, buff=0.58).move_to(4 * RIGHT)
    return VGroup(group, info)


def error_plot(scene):
    errors = [estimate(n) - (np.e - 1) for n in (4, 8)]
    axes = Axes(x_range=[0, 9, 2], y_range=[0, 0.0105, 0.002],
                x_length=7, y_length=4.8,
                axis_config={"stroke_width": 2}).shift(LEFT * 2)
    axes.add_coordinates([4, 8], [0.002, 0.006, 0.010])
    title = Tex("Absolute error").to_edge(UP)
    graph = axes.plot_line_graph([4, 8], errors, line_color=YELLOW,
                                vertex_dot_style={"color": TEAL_A})
    result = MathTex(r"\frac{E_4}{E_8} \approx " +
                     f"{errors[0]/errors[1]:.2f}", color=TEAL_A)
    result.shift(4 * RIGHT)
    scene.play(Write(title), Create(axes), run_time=2)
    scene.play(Create(graph), run_time=2)
    scene.play(Write(result), run_time=1.5)

