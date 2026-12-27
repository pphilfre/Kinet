import {
  boardLiteral,
  construct,
  indent,
  renderer,
  rendererVersion,
  validBoard,
  type Board,
  type Layer,
  type Key,
} from "./motion";

type Span = [number, number];
type Binding = {
  expr: Span;
  callback?: Span;
  inline?: boolean;
  color?: Span;
  text?: Span;
  indirect?: boolean;
  animations?: Record<number, [number, string[]]>;
};
export type Parameter = { name: string; value: number | string; span: Span };
export type PythonControl = Parameter & {
  group: string;
  insertDuration?: boolean;
};

// Retain the original Python around each literal. The editor uses UTF-16 offsets,
// so later controls move by exactly the JS string length of the change.
export function changeControl(
  source: string,
  controls: PythonControl[],
  param: PythonControl,
  value: string,
) {
  const [start, end] = param.span;
  const numeric = typeof param.value === "number";
  if (
    !controls.includes(param) ||
    value === "" ||
    start < 0 ||
    end > source.length ||
    start > end ||
    (numeric ? !Number.isFinite(+value) : !/^#[0-9a-f]{6}$/i.test(value)) ||
    (param.name === "Run time (s)" && +value <= 0)
  )
    throw Error("Invalid scene value.");
  const nextValue = numeric ? Number(value) : value;
  const prefix = param.insertDuration ? ", run_time=" : "";
  const text = prefix + JSON.stringify(nextValue);
  const shift = text.length - (end - start);
  const nextControls = controls.map((c): PythonControl => {
    if (c === param)
      return {
        ...c,
        value: nextValue,
        insertDuration: false,
        span: [start + prefix.length, start + text.length],
      };
    if (c.span[0] < end) return c;
    return { ...c, span: [c.span[0] + shift, c.span[1] + shift] };
  });
  return {
    source: source.slice(0, start) + text + source.slice(end),
    nextControls,
  };
}

export type SceneMap = {
  scene: string;
  board: Board;
  warnings: string[];
  plan: {
    method: Span;
    parameters?: Parameter[];
    controls?: PythonControl[];
    layout?: import("./pluginLayout").PluginLayout;
    pad: string;
    decorated: boolean;
    bindings: Record<string, Binding>;
    background?: Span;
    data?: Span;
    renderer?: Span;
    indent?: string;
    managedBoard?: Board;
    legacy?: boolean;
  };
};
export type Link = SceneMap & { source: string };
type Edit = [Span, string];
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
const number = (x: number) => String(+x.toFixed(10));

function replace(source: string, edits: Edit[]) {
  let limit = source.length;
  for (const [[start, end], value] of edits.sort(([a], [b]) => b[0] - a[0])) {
    if (start < 0 || end > limit || end < start)
      throw Error(
        "Overlapping scene edits. Reopen Studio to refresh the source.",
      );
    source = source.slice(0, start) + value + source.slice(end);
    limit = start;
  }
  return source;
}

// Patch the constructor and the affected animation endpoints, leaving unrelated
// statements, comments, helper functions and other classes byte-for-byte intact.
function patchLayer(
  edits: Edit[],
  binding: Binding | undefined,
  before: Layer,
  after: Layer,
  source: string,
) {
  if (same(before, after)) return true;
  if (!binding || binding.indirect) return false;
  const {
    keys,
    color,
    name,
    math,
    contourColors,
    strokeWidth,
    fillAlpha,
    ...rest
  } = before;
  const {
    keys: poses,
    color: ink,
    name: label,
    math: settings,
    contourColors: shades,
    strokeWidth: width,
    fillAlpha: alpha,
    ...other
  } = after;
  if (!same(contourColors, shades) && (shades || ink === color)) return false;
  if (!same(rest, other) || keys.length !== poses.length) return false;
  let suffix = "";
  if (width !== strokeWidth) {
    if (
      binding.callback ||
      width === undefined ||
      (before.fillAlpha === undefined && strokeWidth === undefined)
    )
      return false;
    suffix += ".set_stroke(width=" + number(width / 0.6) + ")";
  }
  if (alpha !== fillAlpha) {
    if (binding.callback || alpha === undefined || fillAlpha === undefined)
      return false;
    suffix += ".set_fill(opacity=" + number(alpha) + ")";
  }
  if (binding.callback) {
    const a = keys[0],
      b = poses[0];
    if (
      name !== label ||
      !keys.every((k, i) =>
        same(
          {
            ...k,
            x: b.x,
            y: b.y,
            size: b.size,
            angle: b.angle,
            opacity: b.opacity,
          },
          poses[i],
        ),
      )
    )
      return false;
    const pivot =
      "[" + number((a.x - 640) / 90) + ", " + number((360 - a.y) / 90) + ", 0]";
    if (a.size !== b.size)
      suffix +=
        ".scale(" + number(b.size / a.size) + ", about_point=" + pivot + ")";
    if (a.angle !== b.angle)
      suffix +=
        ".rotate(" +
        number(((a.angle - b.angle) * Math.PI) / 180) +
        ", about_point=" +
        pivot +
        ")";
    if (a.x !== b.x || a.y !== b.y)
      suffix +=
        ".shift([" +
        number((b.x - a.x) / 90) +
        ", " +
        number((a.y - b.y) / 90) +
        ", 0])";
    if (ink !== color) suffix += ".set_color(" + JSON.stringify(ink) + ")";
    if (a.opacity !== b.opacity)
      suffix += ".set_opacity(" + number(b.opacity / 100) + ")";
    const body = source.slice(...binding.callback);
    edits.push([
      binding.callback,
      (binding.inline ? "(" + body + ")" : "lambda: " + body + "()") + suffix,
    ]);
    return true;
  }
  if (color !== ink) {
    if (binding.color) edits.push([binding.color, JSON.stringify(ink)]);
    else suffix += ".set_color(" + JSON.stringify(ink) + ")";
  }
  if (name !== label || !same(math, settings)) {
    if (!binding.text) return false;
    if (before.kind === "Text")
      edits.push([binding.text, JSON.stringify(label)]);
    else if (before.kind === "Equation" && name === label && !settings?.parts)
      edits.push([binding.text, JSON.stringify(settings!.formula)]);
    else return false;
  }
  let dx = 0,
    dy = 0,
    angle = 0,
    scale = 1,
    opacity: number | undefined;
  for (let i = 0; i < keys.length; i++) {
    const a = keys[i],
      b = poses[i];
    if (
      a.frame !== b.frame ||
      a.ease !== b.ease ||
      a.draw !== b.draw ||
      !same(a.math, b.math)
    )
      return false;
    const animation = binding.animations?.[a.frame];
    const methods = animation?.[1] ?? [];
    if (methods.includes("move_to")) dx = dy = 0;
    if (methods.some((m) => m === "set_width" || m === "scale_to_fit_width"))
      scale = 1;
    if (methods.includes("set_opacity")) opacity = undefined;
    const delta = (key: keyof Pick<Key, "x" | "y" | "angle">) =>
      b[key] - a[key];
    let change = "";
    if (Math.abs(delta("x") - dx) > 1e-7 || Math.abs(delta("y") - dy) > 1e-7)
      change +=
        ".move_to([" +
        number((b.x - 640) / 90) +
        ", " +
        number((360 - b.y) / 90) +
        ", 0])";
    if (Math.abs(b.size - scale * a.size) > 1e-7)
      change += ".scale(" + number(b.size / (scale * a.size)) + ")";
    if (Math.abs(delta("angle") - angle) > 1e-7)
      change +=
        ".rotate(" + number(((angle - delta("angle")) * Math.PI) / 180) + ")";
    if ((opacity ?? a.opacity) !== b.opacity) {
      change += ".set_opacity(" + number(b.opacity / 100) + ")";
      opacity = b.opacity;
    }
    dx = delta("x");
    dy = delta("y");
    angle = delta("angle");
    scale = b.size / a.size;
    if (i === 0) suffix += change;
    else if (change) {
      if (!animation) return false;
      edits.push([[animation[0], animation[0]], change]);
    }
  }
  if (suffix) edits.push([[binding.expr[1], binding.expr[1]], suffix]);
  return true;
}

export function customRenderer(link: Link) {
  const { renderer, indent } = link.plan;
  if (!renderer) return false;
  const lines = link.source
    .slice(...renderer)
    .split(/\r?\n/)
    .map((line) => line.slice(indent!.length));
  return (
    lines[1] !== "# Generated " + rendererVersion(lines.slice(2, -1).join("\n"))
  );
}

function managedEdits(link: Link, board: Board, data = true): Edit[] {
  const { plan } = link;
  const pad = plan.indent!;
  if (customRenderer(link))
    throw Error(
      "The generated renderer was edited. Keep those changes in Code or restore the renderer to edit DATA visually.",
    );
  const edits: Edit[] = [[plan.renderer!, indent(renderer(board), pad)]];
  if (data)
    edits.push([
      plan.data!,
      indent(boardLiteral(board), pad).slice(pad.length),
    ]);
  return edits;
}

export function refreshRenderer(link: Link) {
  if (!link.plan.renderer || customRenderer(link)) return link.source;
  return replace(
    link.source,
    managedEdits(link, link.plan.managedBoard ?? link.board, false),
  );
}

export function translate(
  link: Link,
  next: Board,
  parameter?: [Parameter, string],
) {
  const { source, board, plan } = link;
  if (!parameter && same(board, next)) return source;
  if (!validBoard(next))
    throw Error("Check the scene values and keyframe order.");
  const edits: Edit[] = [];
  if (parameter) {
    const [p, v] = parameter;
    const numeric = typeof p.value === "number";
    if (
      !plan.parameters?.includes(p) ||
      (numeric ? !Number.isFinite(+v) : !/^#[a-f0-9]{6}$/i.test(v))
    )
      throw Error("Check the Python parameter value.");
    edits.push([p.span, numeric ? String(+v) : JSON.stringify(v)]);
  }
  if (plan.data) {
    const external = board.layers.slice(
      plan.managedBoard?.layers.length ?? board.layers.length,
    );
    for (const l of external) {
      const changed = next.layers.find((item) => item.id === l.id);
      if (
        !changed ||
        !patchLayer(edits, plan.bindings[l.id], l, changed, source)
      )
        throw Error("Edit this extra Python object in its original statement.");
    }
    const managed = {
      ...next,
      layers: next.layers.filter((l) => !external.some((e) => e.id === l.id)),
    };
    if (!same(managed, plan.managedBoard ?? board))
      edits.push(...managedEdits(link, managed));
    return replace(source, edits);
  }
  if (plan.background && next.bg !== board.bg)
    edits.push([plan.background, JSON.stringify(next.bg)]);
  if (
    !plan.legacy &&
    board.aspect === next.aspect &&
    board.end === next.end &&
    (next.bg === board.bg || plan.background) &&
    board.layers.length === next.layers.length &&
    board.layers.every((l, i) =>
      patchLayer(edits, plan.bindings[l.id], l, next.layers[i], source),
    )
  )
    return replace(source, edits);

  if (plan.parameters)
    throw Error(
      "This scene uses redraw callbacks. Change its structure and timing in Python.",
    );
  // A structural edit needs the full timeline. Preserve the handwritten method
  // as a recoverable sibling and never deactivate partially understood code.
  if ((link.warnings.length && !plan.legacy) || plan.decorated)
    throw Error(
      "This edit would replace unsupported Python. Edit the relevant statements in Code.",
    );
  const start = plan.method[0];
  let backup = "_kinet_original_construct";
  while (source.includes(backup)) backup += "_";
  const original = source
    .slice(start)
    .replace(/^def\s+construct\b/, "def " + backup);
  if (original === source.slice(start))
    throw Error("Cannot locate construct(self).");
  return (
    source.slice(0, start) +
    construct(next, plan.pad).slice(plan.pad.length) +
    "\n\n" +
    plan.pad +
    original
  );
}
