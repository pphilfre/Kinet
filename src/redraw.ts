import type { Layer, Key } from "./motion";
type Point = [number, number];
type Track = {
  initial: number;
  segments: [number, number, number, number, Key["ease"]][];
};
type Change =
  | ["shift", Point]
  | ["set_color", string]
  | ["rotate" | "scale" | "set_opacity", number, Point | null];
type Shape = { color: string; width: number; changes: Change[] } & (
  | { kind: "Circle" | "Dot"; center: Point; radius: number; fill: number }
  | { kind: "Line" | "DashedLine"; start: Point; end: Point; dash: number }
  | { kind: "VMobject"; point: Point; samples: number }
);
export type Program = {
  ops: (
    | ["num", number]
    | ["tracker", string]
    | ["sin" | "cos" | "tan" | "abs" | "sqrt", number]
    | ["sample" | "+" | "-" | "*" | "/" | "min" | "max", number, number]
  )[];
  tracks: Record<string, Track>;
  shapes: Shape[];
  basis: { x: number; y: number; size: number; color: string };
};

function value(track: Track, t: number) {
  let v = track.initial;
  for (const [start, end, from, to, ease] of track.segments) {
    if (t < start) break;
    if (t >= end) {
      v = to;
      continue;
    }
    const x = (t - start) / (end - start);
    const u =
      ease === "Linear"
        ? x
        : ease === "Ease in"
          ? x * x
          : ease === "Ease out"
            ? x * (2 - x)
            : x * x * (3 - 2 * x);
    return from + (to - from) * u;
  }
  return v;
}

// The registers describe one point of a sampled curve. Reuse them for the
// whole frame, including all primitives returned by the same callback.
export function evaluate({ ops, tracks, shapes }: Program, frame: number) {
  const r = new Float64Array(ops.length);
  const time = Object.fromEntries(
    Object.entries(tracks).map(([k, t]) => [k, value(t, frame)]),
  );
  function run(u: number) {
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      switch (op[0]) {
        case "tracker":
          r[i] = time[op[1]];
          break;
        case "num":
          r[i] = op[1];
          break;
        case "+":
          r[i] = r[op[1]] + r[op[2]];
          break;
        case "-":
          r[i] = r[op[1]] - r[op[2]];
          break;
        case "*":
          r[i] = r[op[1]] * r[op[2]];
          break;
        case "/":
          r[i] = r[op[1]] / r[op[2]];
          break;
        case "sample":
          r[i] = r[op[1]] + (r[op[2]] - r[op[1]]) * u;
          break;
        case "min":
        case "max":
          r[i] = Math[op[0]](r[op[1]], r[op[2]]);
          break;
        default:
          r[i] = Math[op[0]](r[op[1]]);
      }
    }
  }
  run(0);
  return shapes.map((s) => {
    let color = s.color,
      opacity = 1,
      scale = 1;
    for (const op of s.changes) {
      if (op[0] === "set_color") color = op[1];
      if (op[0] === "set_opacity") opacity = r[op[1]];
      if (op[0] === "scale") scale *= Math.abs(r[op[1]]);
    }
    function point([a, b]: Point): Point {
      let x = r[a],
        y = r[b];
      for (const op of s.changes) {
        if (op[0] === "shift") {
          x += r[op[1][0]];
          y += r[op[1][1]];
        }
        if (op[0] === "scale" || op[0] === "rotate") {
          const cx = op[2] ? r[op[2][0]] : 0,
            cy = op[2] ? r[op[2][1]] : 0;
          const k = r[op[1]],
            c = op[0] === "scale" ? k : Math.cos(k),
            sin = op[0] === "scale" ? 0 : Math.sin(k);
          [x, y] = [
            cx + (x - cx) * c - (y - cy) * sin,
            cy + (x - cx) * sin + (y - cy) * c,
          ];
        }
      }
      return [640 + 90 * x, 360 - 90 * y];
    }
    let points: Point[],
      radius = 0,
      fill = 0,
      dash = 0;
    if ("center" in s) {
      points = [point(s.center)];
      radius = 90 * scale * Math.abs(r[s.radius]);
      fill = s.fill;
    } else if ("start" in s) {
      points = [point(s.start), point(s.end)];
      if (s.kind === "DashedLine") dash = s.dash * 90 * scale;
    } else {
      points = Array.from({ length: s.samples }, (_, j) => {
        run(j / (s.samples - 1));
        return point(s.point);
      });
    }
    return {
      color,
      opacity,
      points,
      radius,
      fill,
      dash,
      width: s.kind === "Dot" ? 0 : s.width,
    };
  });
}

export function previewFrame(p: Program) {
  const segment = Object.values(p.tracks).find((t) => t.segments.length)
    ?.segments[0];
  return segment
    ? Math.round(segment[0] + (segment[1] - segment[0]) * 0.55)
    : 0;
}

export function redrawBounds(p: Program, frame: number) {
  const shapes = evaluate(p, frame);
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity;
  for (const { points, radius } of shapes)
    for (const [x, y] of points) {
      left = Math.min(left, x - radius);
      right = Math.max(right, x + radius);
      top = Math.min(top, y - radius);
      bottom = Math.max(bottom, y + radius);
    }
  const size = Math.max(2, right - left),
    x = (left + right) / 2,
    y = (top + bottom) / 2;
  return {
    x,
    y,
    size,
    height: Math.max(4, bottom - top),
    color: shapes[0].color,
  };
}

// A fixed pivot keeps edits stable as the points move during playback.
export function prepareRedraw(layer: Layer) {
  const p = layer.redraw!;
  const { x, y, size, height, color } = redrawBounds(p, previewFrame(p));
  p.basis = { x, y, size, color };
  layer.color = color;
  layer.aspect = height / size;
  for (const k of layer.keys) Object.assign(k, { x, y, size });
}
