import { maths, defaults, checkMath, type Settings } from "./maths";
import { hasParts, verifyParts } from "./parts";
import { partsSource } from "./partsSource";
import { animatedMath } from "./animatedMath";
import { mathSource } from "./mathSource";
const pathKinds = [
  "Arc",
  "Sector",
  "Rounded rectangle",
  "Dashed line",
  "Double arrow",
  "Polygon",
  "Cubic Bézier",
] as const;
export const kinds = [
  "Circle",
  "Box",
  "Triangle",
  "Text",
  "Rectangle",
  "Ellipse",
  "Star",
  "Diamond",
  "Pentagon",
  "Hexagon",
  "Arrow",
  "Line",
  "Cross",
  "Right triangle",
  ...pathKinds,
  ...maths,
] as const;
export const curves = [
  "Smooth",
  "Linear",
  "Ease in",
  "Ease out",
  "Hold",
] as const;
export const limits = {
  x: [-1280, 2560],
  y: [-720, 1440],
  size: [2, 2560],
  angle: [-3600, 3600],
  opacity: [0, 100],
};
export type Pose = Record<keyof typeof limits, number>;
export type Key = Pose & {
  math?: Settings;
  draw?: number;
  frame: number;
  ease: (typeof curves)[number];
};
export type Layer = {
  id: string;
  name: string;
  kind: (typeof kinds)[number];
  color: string;
  fill?: string;
  groups?: string[];
  intro?:
    "Write" | "Create" | "DrawBorderThenFill" | "GrowFromCenter" | "FadeIn";
  fillAlpha?: number;
  nativeText?: boolean;
  bold?: boolean;
  aspect?: number;
  strokeWidth?: number;
  contours?: Point[][];
  contourColors?: string[];
  closed?: boolean;
  redraw?: import("./redraw").Program;
  outFrame?: number;
  hidden: boolean;
  math?: Settings;
  keys: Key[];
};
export type Board = {
  aspect?: "16:9" | "9:16" | "1:1";
  end: number;
  bg: string;
  layers: Layer[];
};
export const fps = 60;
export type Point = [number, number];
function regular(n: number, star = false): Point[] {
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n - Math.PI / 2,
      r = star && i % 2 ? 0.44 : 1;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const x = Math.max(...pts.map((p) => p[0])),
    top = Math.min(...pts.map((p) => p[1])),
    bot = Math.max(...pts.map((p) => p[1]));
  return pts.map(([a, b]) => [
    +(a / x / 2).toFixed(5),
    +((b - (top + bot) / 2) / x / 2).toFixed(5),
  ]);
}
export const shapes: Partial<Record<Layer["kind"], Point[]>> = {
  Rectangle: [
    [-0.5, -0.28],
    [0.5, -0.28],
    [0.5, 0.28],
    [-0.5, 0.28],
  ],
  Star: regular(10, true),
  Diamond: regular(4),
  Pentagon: regular(5),
  Hexagon: regular(6),
  Arrow: [
    [-0.5, -0.055],
    [0.15, -0.055],
    [0.15, -0.21],
    [0.5, 0],
    [0.15, 0.21],
    [0.15, 0.055],
    [-0.5, 0.055],
  ],
  Line: [
    [-0.5, -0.012],
    [0.5, -0.012],
    [0.5, 0.012],
    [-0.5, 0.012],
  ],
  Cross: [
    [-0.12, -0.5],
    [0.12, -0.5],
    [0.12, -0.12],
    [0.5, -0.12],
    [0.5, 0.12],
    [0.12, 0.12],
    [0.12, 0.5],
    [-0.12, 0.5],
    [-0.12, 0.12],
    [-0.5, 0.12],
    [-0.5, -0.12],
    [-0.12, -0.12],
  ],
  "Right triangle": [
    [-0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ],
};

export const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));
function pathPreset(kind: Layer["kind"]): Partial<Layer> {
  const solid = (row: Point[], aspect: number): Partial<Layer> => ({
    contours: [row],
    closed: true,
    aspect,
    fillAlpha: 1,
    strokeWidth: 0,
  });
  const lines = (rows: Point[][], aspect: number): Partial<Layer> => ({
    contours: rows,
    closed: false,
    aspect,
    fillAlpha: 0,
    strokeWidth: 3,
  });
  switch (kind) {
    case "Arc":
    case "Sector": {
      const arc = Array.from({ length: 65 }, (_, i): Point => [
        0.5 * Math.cos((i * Math.PI) / 64),
        0.25 - 0.5 * Math.sin((i * Math.PI) / 64),
      ]);
      return kind === "Arc" ? lines([arc], 0.5) : solid(arc, 0.5);
    }
    case "Dashed line":
      return lines(
        Array.from({ length: 12 }, (_, i) => [
          [i / 11.6 - 0.5, 0],
          [(i + 0.6) / 11.6 - 0.5, 0],
        ]),
        0.06,
      );
    case "Double arrow":
      return solid(
        [
          [-0.5, 0],
          [-0.3, -0.13],
          [-0.3, -0.035],
          [0.3, -0.035],
          [0.3, -0.13],
          [0.5, 0],
          [0.3, 0.13],
          [0.3, 0.035],
          [-0.3, 0.035],
          [-0.3, 0.13],
        ],
        0.26,
      );
    case "Polygon":
      return solid(regular(8), 1);
    case "Cubic Bézier":
      return lines(
        [
          Array.from({ length: 65 }, (_, i): Point => {
            const t = i / 64;
            return [t - 0.5, 3 * t * (1 - t) * (2 * t - 1)];
          }),
        ],
        0.58,
      );
    case "Rounded rectangle":
      return solid(
        [
          [1, 1],
          [-1, 1],
          [-1, -1],
          [1, -1],
        ].flatMap(([x, y], j) =>
          Array.from({ length: 13 }, (_, i): Point => {
            const angle = ((j + i / 12) * Math.PI) / 2;
            return [
              0.4 * x + 0.1 * Math.cos(angle),
              0.2 * y + 0.1 * Math.sin(angle),
            ];
          }),
        ),
        0.6,
      );
    default:
      return {};
  }
}
export function layer(
  kind: Layer["kind"],
  color: string,
  x = 640,
  y = 360,
  size = 180,
): Layer {
  return {
    id: crypto.randomUUID(),
    ...pathPreset(kind),
    kind,
    ...(kind === "Text" || kind === "Equation" ? { nativeText: true } : {}),
    name: kind === "Text" ? "Kinet" : kind,
    color,
    hidden: false,
    ...(defaults(kind) ? { math: defaults(kind) } : {}),
    keys: [{ frame: 0, x, y, size, angle: 0, opacity: 100, ease: "Smooth" }],
  };
}
export function starterBoard(): Board {
  const box = layer("Box", "#a593ff", 640, 360, 245);
  const ball = layer("Circle", "#ffbd76", 280, 360, 125);
  const dot = layer("Circle", "#6ce2db", 1000, 360, 76);
  box.name = "Core";
  ball.name = "Amber";
  dot.name = "Mint";
  for (const [i, l] of [box, ball, dot].entries()) {
    l.id = ["core", "amber", "mint"][i];
    const k = l.keys[0];
    const steps = i ? 24 : 4;
    if (i) k.ease = "Linear";
    for (let j = 1; j <= steps; j++) {
      const angle = (j * 2 * Math.PI) / steps;
      l.keys.push({
        ...k,
        frame: (j * 240) / steps,
        x: Math.round(640 + (k.x - 640) * Math.cos(angle)),
        y: Math.round(360 + (k.x - 640) * Math.sin(angle) * 0.68),
        angle: i ? 0 : j * 90,
        size: i
          ? Math.round(
              k.size * (1 + 0.3 * Math.sin(angle) * (i === 1 ? -1 : 1)),
            )
          : j % 2
            ? k.size * 0.8
            : k.size,
      });
    }
  }
  return { end: 240, bg: "#101426", layers: [box, ball, dot] };
}
export function sample(keys: Key[], frame: number): Key {
  const b = keys.findIndex((k) => k.frame > frame);
  if (b <= 0) {
    const pose = { ...keys[b === 0 ? 0 : keys.length - 1], frame };
    if (!keys.some((k) => k.frame === frame)) delete pose.math;
    return pose;
  }
  const a = keys[b - 1],
    z = keys[b],
    t = (frame - a.frame) / (z.frame - a.frame);
  const u = [t * t * (3 - 2 * t), t, t * t, t * (2 - t), 0][
    curves.indexOf(a.ease)
  ];
  const out = { ...a, frame };
  if (frame !== a.frame) delete out.math;
  for (const p of Object.keys(limits) as (keyof Pose)[])
    out[p] += u * (z[p] - a[p]);
  if (a.draw !== undefined || z.draw !== undefined)
    out.draw = (a.draw ?? 100) + u * ((z.draw ?? 100) - (a.draw ?? 100));
  return out;
}
export function insert(keys: Key[], key: Key) {
  return [...keys.filter((k) => k.frame !== key.frame), key].sort(
    (a, b) => a.frame - b.frame,
  );
}
const legacy = "# Kinet motion v1 ";
const prefix = "# Kinet motion v2 ";
function oldSource(board: Board) {
  const data = JSON.stringify(board);
  return (
    legacy +
    data +
    `
# Edit in Kinet Motion. Manual changes switch this file to Python only.
from manim import *
import json

DATA = json.loads(${JSON.stringify(data)})

def pose(keys, frame):
    left = keys[0]
    if frame <= left["frame"]:
        return left
    for right in keys[1:]:
        if frame < right["frame"]:
            t = (frame - left["frame"]) / (right["frame"] - left["frame"])
            u = {"Smooth": t*t*(3-2*t), "Linear": t, "Ease in": t*t,
                 "Ease out": t*(2-t), "Hold": 0}[left["ease"]]
            return {p: left[p] + u*(right[p]-left[p])
                    for p in ("x","y","size","angle","opacity")}
        left = right
    return left

class Motion(Scene):
    def construct(self):
        self.camera.background_color = DATA["bg"]
        unit = config.frame_width / 1280
        layers = [l for l in DATA["layers"] if not l["hidden"]]
        def make(l):
            if l["kind"] == "Text":
                return Text(l["name"], font="Arial", color=l["color"])
            obj = {"Circle": Circle, "Triangle": Triangle, "Box": Square}[l["kind"]]()
            return obj.set_fill(l["color"], opacity=1).set_stroke(width=0)
        originals = [make(l) for l in layers]
        group = VGroup(*(o.copy() for o in originals))
        def draw(objects, alpha):
            for obj, base, layer in zip(objects, originals, layers):
                p = pose(layer["keys"], round(alpha * DATA["end"], 8))
                shape = base.copy().scale_to_fit_width(p["size"] * unit)
                shape.move_to(ORIGIN).rotate(-p["angle"] * DEGREES, about_point=ORIGIN)
                shape.shift(unit * ((p["x"]-640)*RIGHT + (360-p["y"])*UP))
                obj.become(shape.set_opacity(p["opacity"]/100))
        duration = DATA["end"] / 30
        if layers:
            draw(group, 0)
            self.add(group)
            self.play(UpdateFromAlphaFunc(group, draw, rate_func=linear), run_time=duration)
        else:
            self.wait(duration)
`
  );
}
function v2Source(board: Board) {
  const source = mathSource(baseSource(board), board);
  const generated = board.layers.some(
    (l) =>
      l.fill ||
      (l.kind === "Graph" && l.strokeWidth !== undefined) ||
      l.math?.params ||
      l.math?.xlabel ||
      l.math?.ylabel ||
      l.math?.grid ||
      l.math?.intercepts ||
      l.math?.compareWith ||
      l.math?.point !== undefined ||
      hasParts(l) ||
      l.keys.some((k) => k.math),
  )
    ? partsSource(animatedMath(source, board), board)
    : source;
  if (
    !board.layers.some(
      (l) =>
        l.intro ||
        l.nativeText ||
        l.fillAlpha !== undefined ||
        l.contours ||
        l.strokeWidth !== undefined,
    )
  )
    return generated;
  return generated
    .replace(
      'return Text(l["name"], font="Arial", color=l["color"])',
      'return Text(l["name"], color=l["color"]) if l.get("nativeText") or l.get("intro") else Text(l["name"], font="Arial", color=l["color"])',
    )
    .replace(
      '        duration = DATA["end"] / 60',
      `                if "fillAlpha" in layer:
                    obj.set_fill(layer["color"],opacity=opacity*layer["fillAlpha"]).set_stroke(layer["color"],width=4,opacity=opacity)
                effect = layer.get("intro")
                keys = layer["keys"]
                if effect and len(keys)>1:
                    elapsed = alpha * DATA["end"] - keys[0]["frame"]
                    duration_frames = keys[1]["frame"] - keys[0]["frame"]
                    if 0 <= elapsed < duration_frames:
                        animation = {"Write": Write, "Create": Create, "DrawBorderThenFill": DrawBorderThenFill, "GrowFromCenter": GrowFromCenter, "FadeIn": FadeIn}[effect](obj,run_time=duration_frames/60)
                        animation.begin()
                        animation.interpolate(elapsed/duration_frames)
                        obj.resume_updating()
        duration = DATA["end"] / 60`,
    );
}
function baseSource(board: Board) {
  const base = oldSource(board);
  const body = base.indexOf("\ndef pose(") + 1;
  const points = Object.fromEntries(
    board.layers
      .filter((l) => shapes[l.kind])
      .map((l) => [l.kind, shapes[l.kind]]),
  );
  return (
    prefix +
    base.slice(legacy.length, body) +
    "POLYGONS = " +
    JSON.stringify(points) +
    "\n\n" +
    base
      .slice(body)
      .replace(
        'obj = {"Circle"',
        `if l["kind"] in POLYGONS:
                points = POLYGONS[l["kind"]]
                obj = Polygon(*[np.array([x, -y, 0]) for x,y in points])
            elif l["kind"] == "Ellipse":
                obj = Ellipse(width=2, height=1.15)
            else:
                obj = {"Circle"`,
      )
      .replace(
        'obj.become(shape.set_opacity(p["opacity"]/100))',
        `opacity = p["opacity"]/100 if alpha*DATA["end"] + 1e-6 >= layer["keys"][0]["frame"] else 0
                obj.become(shape.set_opacity(opacity))`,
      )
      .replace('duration = DATA["end"] / 30', 'duration = DATA["end"] / 60')
  );
}
// The single editable value in v3 is executable Python. Keep each pose on
// its own line, and never substitute Python keywords inside quoted strings.
const header = "# Kinet scene v3\n";
const keywords = /"(?:\\.|[^"\\])*"|\b(?:true|false|null|True|False|None)\b/g;
function literal(value: unknown) {
  return JSON.stringify(value).replace(keywords, (s) =>
    s === "true" ? "True" : s === "false" ? "False" : s === "null" ? "None" : s,
  );
}

export function boardLiteral(board: Board) {
  const rows = board.layers.map(
    ({ keys, ...properties }) =>
      "    " +
      literal(properties).slice(0, -1) +
      ', "keys": [\n' +
      keys.map((k) => "        " + literal(k)).join(",\n") +
      "\n    ]}",
  );
  return (
    '{"end": ' +
    board.end +
    (board.aspect ? ', "aspect": ' + literal(board.aspect) : "") +
    ', "bg": ' +
    literal(board.bg) +
    ', "layers": [\n' +
    rows.join(",\n") +
    "\n]}"
  );
}
export function indent(s: string, spaces: string) {
  return s.replace(/^(?=.)/gm, spaces);
}

// Scope all generated helpers to construct so other scenes and the user's
// module-level names survive. Keep v1/v2 generation intact for migration.
export function renderer(board: Board, overlay = false) {
  const source = v2Source(board);
  const start = source.indexOf("\nPOLYGONS = ") + 1;
  const end = source.indexOf("\nclass Motion(Scene):", start);
  let draw = source
    .slice(source.indexOf("        self.camera.background_color", end))
    .replace(/^        /gm, "")
    .trimEnd();
  if (board.aspect && board.aspect !== "16:9")
    draw = draw.replace(
      "unit = config.frame_width / 1280",
      "unit = config.frame_height / 720",
    );
  if (
    board.layers.some(
      (l) =>
        l.contours ||
        (l.kind === "Line" && l.strokeWidth !== undefined) ||
        (l.fillAlpha !== undefined && l.strokeWidth !== undefined),
    )
  ) {
    draw = draw
      .replace(
        "def make(l):",
        `def make(l):
    if "contours" in l or (l["kind"]=="Line" and "strokeWidth" in l):
        paths = VGroup()
        for row in l.get("contours", [[[-.5,0],[.5,0]]]):
            points = [np.array([x,-y,0.]) for x,y in row]
            if l.get("closed"):
                points.append(points[0])
            paths.add(VMobject().set_points_as_corners(points))
        return paths.set_color(l["color"])`,
      )
      .replace(
        'if "fillAlpha" in layer:',
        'if "fillAlpha" in layer or "contours" in layer or (layer["kind"]=="Line" and "strokeWidth" in layer):',
      )
      .replace('opacity*layer["fillAlpha"]', 'opacity*layer.get("fillAlpha",0)')
      .replace(
        "width=4,opacity=opacity",
        'width=layer.get("strokeWidth",2.4)/.6,opacity=opacity',
      );
  }
  if (board.layers.some((l) => l.contourColors)) {
    draw = draw.replace(
      'effect = layer.get("intro")',
      `for part, ink in zip(obj.submobjects,layer.get("contourColors",[])):
            part.set_stroke(ink)
        effect = layer.get("intro")`,
    );
  }
  if (board.layers.some((l) => l.outFrame !== undefined))
    draw = draw.replace(
      'opacity = p["opacity"]/100 if ',
      'opacity = p["opacity"]/100 if alpha*DATA["end"]+1e-6 < layer.get("outFrame",36001) and ',
    );
  if (overlay) {
    // Use the host scene clock. A second self.play would extend its duration.
    const stop = draw.lastIndexOf("\nduration = DATA");
    if (stop < 0) throw Error("Unsupported overlay renderer");
    draw =
      draw.slice(0, stop) +
      `
if layers:
    draw(group, 0)
    group.set_z_index(100)
    def advance(mob, dt, elapsed=[0]):
        elapsed[0] += dt
        draw(mob, min(1, elapsed[0] * 60 / DATA["end"]))
    group.add_updater(advance)
    self.add(group)`;
  }
  const helpers = source.slice(start, end).trimEnd();
  const names = [
    "config",
    "ORIGIN",
    "RIGHT",
    "UP",
    "DOWN",
    "DEGREES",
    "linear",
    "Circle",
    "Triangle",
    "Square",
    "Ellipse",
    "Polygon",
    "Text",
    "VGroup",
    "UpdateFromAlphaFunc",
    "MathTex",
    "Vector",
    "Axes",
    "VMobject",
    "Write",
    "Create",
    "DrawBorderThenFill",
    "GrowFromCenter",
    "FadeIn",
  ];
  const parts = board.layers.some(hasParts);
  if (parts) names.push("SingleStringMathTex");
  if (helpers.includes("plot_trackers={}")) names.push("ValueTracker");
  const engine = overlay || parts ? "manim" : "manimgx";
  const body = [
    "import json",
    "import numpy as np",
    "from " + engine + " import (" + names.join(", ") + ")",
    helpers,
    draw,
  ].join("\n");
  const code =
    "def _kinet_render(DATA):\n" +
    indent(body, "    ") +
    "\n_kinet_render(DATA)";
  return [
    "# Kinet renderer",
    "# Generated " + rendererVersion(code),
    code,
    "# End Kinet renderer",
  ].join("\n");
}

// Detect manual changes to generated helpers independently of DATA edits.
export function rendererVersion(code: string) {
  let version = 0;
  for (let i = 0; i < code.length; i++)
    version = (Math.imul(version, 31) + code.charCodeAt(i)) >>> 0;
  return version.toString(16);
}

export function construct(board: Board, pad = "    ") {
  return (
    pad +
    "def construct(self):\n" +
    indent(
      "DATA = " + boardLiteral(board) + "\n\n" + renderer(board),
      pad + "    ",
    )
  );
}
export function compile(board: Board) {
  return (
    header +
    "from " +
    (board.layers.some(hasParts) ? "manim" : "manimgx") +
    " import *\n\nclass Motion(Scene):\n" +
    construct(board) +
    "\n"
  );
}

export function decode(source: string): Board | null {
  if (source.startsWith(header)) {
    const data = source.match(
      /^        DATA = (.*?^\s*\]\})\n\n        # Kinet renderer$/ms,
    )?.[1];
    if (!data) return null;
    try {
      const board = JSON.parse(
        data.replace(keywords, (s) =>
          s === "True"
            ? "true"
            : s === "False"
              ? "false"
              : s === "None"
                ? "null"
                : s,
        ),
      );
      // Fast path only for our own output. Other edits go through Python AST
      // inspection, which preserves surrounding user code and checks syntax.
      return validBoard(board) &&
        !board.layers.some((l: Layer) => l.redraw) &&
        compile(board) === source
        ? board
        : null;
    } catch {
      return null;
    }
  }
  const old = source.startsWith(legacy);
  if (!old && !source.startsWith(prefix)) return null;
  try {
    const b: Board = JSON.parse(
      source.slice(prefix.length, source.indexOf("\n")),
    );
    if (!validBoard(b, old)) return null;
    if (old) return oldSource(b) === source ? retime(b, b.end * 2) : null;
    return v2Source(b) === source ? b : null;
  } catch {
    return null;
  }
}

export function validBoard(b: Board, old = false) {
  try {
    const color = (s: string) =>
      typeof s === "string" && /^#[a-f0-9]{6}$/i.test(s);
    const ids = new Set();
    if (
      !color(b.bg) ||
      !Number.isInteger(b.end) ||
      b.end < 1 ||
      b.end > (old ? 18000 : 36000) ||
      !Array.isArray(b.layers)
    )
      return false;
    for (const l of b.layers) {
      if (
        (pathKinds.some((kind) => kind === l.kind) && !l.contours) ||
        (l.contourColors !== undefined &&
          (!Array.isArray(l.contourColors) ||
            l.contourColors.length !== l.contours?.length ||
            !l.contourColors.every(color))) ||
        (l.contours !== undefined &&
          (!Array.isArray(l.contours) ||
            !l.contours.length ||
            typeof l.closed !== "boolean" ||
            l.contours.some(
              (row) =>
                !Array.isArray(row) ||
                row.length < 2 ||
                row.some(
                  (pt) =>
                    !Array.isArray(pt) ||
                    pt.length !== 2 ||
                    pt.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e5),
                ),
            ) ||
            l.contours.reduce((n, row) => n + row.length, 0) > 4096)) ||
        (l.strokeWidth !== undefined &&
          (!Number.isFinite(l.strokeWidth) ||
            l.strokeWidth < 0 ||
            l.strokeWidth > 600)) ||
        (l.groups !== undefined &&
          (!Array.isArray(l.groups) ||
            l.groups.some((g) => typeof g !== "string" || !g))) ||
        (l.fillAlpha !== undefined &&
          (!Number.isFinite(l.fillAlpha) ||
            l.fillAlpha < 0 ||
            l.fillAlpha > 1)) ||
        (l.intro !== undefined &&
          ![
            "Write",
            "Create",
            "FadeIn",
            "DrawBorderThenFill",
            "GrowFromCenter",
          ].includes(l.intro)) ||
        typeof l.id !== "string" ||
        !l.id ||
        ids.has(l.id) ||
        !color(l.color) ||
        (l.fill !== undefined && (l.kind !== "Graph" || !color(l.fill))) ||
        !kinds.includes(l.kind) ||
        typeof l.hidden !== "boolean" ||
        typeof l.name !== "string" ||
        !l.name.trim() ||
        l.name.length > 80 ||
        !Array.isArray(l.keys) ||
        !l.keys.length
      )
        return false;
      if (
        l.outFrame !== undefined &&
        (!Number.isInteger(l.outFrame) ||
          l.outFrame <= l.keys[0].frame ||
          l.outFrame > 36000)
      )
        return false;
      checkMath(l.kind, l.math);
      if (hasParts(l))
        for (const m of [
          l.math!,
          ...l.keys.flatMap((k) => (k.math ? [k.math] : [])),
        ])
          verifyParts(m);
      ids.add(l.id);
      let prev = -1;
      for (const k of l.keys) {
        if (k.math !== undefined) checkMath(l.kind, k.math);
        if (
          (k.draw !== undefined &&
            (l.kind !== "Graph" ||
              !Number.isFinite(k.draw) ||
              k.draw < 0 ||
              k.draw > 100)) ||
          !Number.isInteger(k.frame) ||
          k.frame <= prev ||
          k.frame > b.end ||
          !curves.includes(k.ease)
        )
          return false;
        prev = k.frame;
        for (const p of Object.keys(limits) as (keyof Pose)[])
          if (
            !Number.isFinite(k[p]) ||
            clamp(k[p], limits[p][0], limits[p][1]) !== k[p]
          )
            return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

// Reserve a distinct frame for each remaining key even when rounding collapses intervals.
export function retime(board: Board, requested: number): Board {
  const end = clamp(
    Math.round(requested),
    Math.max(1, ...board.layers.map((l) => l.keys.length - 1)),
    36000,
  );
  const layers = board.layers.map((l) => {
    let previous = -1;
    const keys = l.keys.map((k, i) => {
      const frame = clamp(
        Math.round((k.frame * end) / board.end),
        previous + 1,
        end - (l.keys.length - 1 - i),
      );
      previous = frame;
      return { ...k, frame };
    });
    if (l.outFrame !== undefined)
      return {
        ...l,
        keys,
        outFrame: Math.min(
          36000,
          Math.max(
            keys[0].frame + 1,
            Math.round((l.outFrame * end) / board.end),
          ),
        ),
      };
    return { ...l, keys };
  });
  return { ...board, end, layers };
}
