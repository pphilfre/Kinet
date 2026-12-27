import type { Board } from "./motion";
import { segments } from "./maths";

// Only include these constructors when needed so existing generated files round-trip.
export function mathSource(source: string, b: Board) {
  if (!b.layers.some((l) => l.math)) return source;
  const plots = Object.fromEntries(
    b.layers
      .filter((l) => l.kind === "Graph")
      .map((l) => [l.id, segments(l.math!)]),
  );
  const offset = source.indexOf("\ndef pose(") + 1;
  return (
    source.slice(0, offset) +
    source
      .slice(offset)
      .replace(
        "def pose(",
        () => `PLOTS = json.loads(${JSON.stringify(JSON.stringify(plots))})

def mathematical_object(layer):
    m, kind, color = layer["math"], layer["kind"], layer["color"]
    if kind == "Equation":
        return MathTex(m["formula"], color=color)
    x, y = m["horizontal"], m["vertical"]
    if kind == "Vector":
        return Vector([x, y, 0], color=color, stroke_width=6,
                      tip_length=0.28, max_tip_length_to_length_ratio=0.18)
    ink = color if kind == "Axes" else "#a8b4cd"
    axes = Axes(x_range=[-x,x,1], y_range=[-y,y,1], x_length=8, y_length=4.5,
                tips=False, axis_config={"color":ink,"stroke_width":2,"tick_size":0.055})
    labels = VGroup(Text("x",font="Arial",color=ink), Text("y",font="Arial",color=ink))
    labels[0].scale_to_fit_height(0.18).move_to([3.80,-0.24,0])
    labels[1].scale_to_fit_height(0.18).move_to([0.22,2.04,0])
    result = VGroup(axes, labels)
    for row in PLOTS.get(layer["id"], []):
        curve = axes.plot_line_graph([p[0] for p in row], [p[1] for p in row],
                                     line_color=color, add_vertex_dots=False, stroke_width=4)
        result.add(curve)
    return result

def pose(`,
      )
      .replace(
        "return {p: left[p] + u*(right[p]-left[p])",
        'return {"draw": left.get("draw",100) + u*(right.get("draw",100)-left.get("draw",100)), **{p: left[p] + u*(right[p]-left[p])',
      )
      .replace('"angle","opacity")}', '"angle","opacity")}}')
      .replace(
        "def make(l):",
        `def make(l):
            if "math" in l:
                return mathematical_object(l)`,
      )
      .replace(
        'shape = base.copy().scale_to_fit_width(p["size"] * unit)',
        `if layer["kind"] == "Vector":
                    shape = base.copy().scale(p["size"] * unit / 5)
                else:
                    shape = base.copy().scale_to_fit_width(p["size"] * unit)`,
      )
      .replace(
        "obj.become(shape.set_opacity(opacity))",
        `if "math" in layer:
                    if layer["kind"] == "Graph" and p.get("draw",100) < 100:
                        for graph in shape.submobjects[2:]:
                            path = graph["line_graph"]
                            lengths = np.linalg.norm(np.asarray(path.get_end_anchors()) - np.asarray(path.get_start_anchors()), axis=1)
                            distances = np.r_[0, lengths.cumsum()]
                            fraction = np.interp(distances[-1]*p["draw"]/100, distances, np.linspace(0,1,len(distances)))
                            path.pointwise_become_partial(path.copy(), 0, fraction)
                    for part in shape.family_members_with_points():
                        part.set_fill(opacity=part.get_fill_opacity()*opacity, family=False)
                        part.set_stroke(opacity=part.get_stroke_opacity()*opacity, family=False)
                    obj.become(shape)
                else:
                    obj.become(shape.set_opacity(opacity))`,
      )
  );
}
