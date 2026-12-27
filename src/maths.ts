import jsep from "jsep";
import katex from "katex";

export const maths = ["Equation", "Graph", "Axes", "Vector"] as const;
export type Settings = {
  parts?: Record<number, import("./parts").Adjustment>;
  formula?: string;
  from?: number;
  to?: number;
  xlabel?: string;
  ylabel?: string;
  grid?: boolean;
  point?: number;
  tangent?: boolean;
  intercepts?: boolean;
  compareWith?: string;
  params?: Record<string, number>;
  horizontal?: number;
  vertical?: number;
};
export function defaults(kind: string): Settings | undefined {
  if (kind === "Equation") return { formula: String.raw`e^{i\pi}+1=0` };
  if (kind === "Vector") return { horizontal: 3, vertical: 2 };
  if (kind === "Graph" || kind === "Axes")
    return {
      horizontal: 5,
      vertical: 3,
      ...(kind === "Graph" ? { formula: "sin(x)" } : {}),
    };
}
const functions = new Map(
  Object.entries({
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    log: Math.log,
    exp: Math.exp,
    abs: Math.abs,
    sqrt: Math.sqrt,
  }),
);
type Fn = (x: number) => number;
function expression(node: jsep.Expression, params: Record<string, number>): Fn {
  if (
    node.type === "Literal" &&
    typeof node.value === "number" &&
    Number.isFinite(node.value)
  ) {
    const n = node.value;
    return () => n;
  }
  if (node.type === "Identifier") {
    if (Object.hasOwn(params, String(node.name)))
      return () => params[String(node.name)];
    if (node.name === "x") return (x) => x;
    if (node.name === "pi") return () => Math.PI;
    if (node.name === "e") return () => Math.E;
  }
  if (node.type === "UnaryExpression" && node.operator === "-") {
    const f = expression(node.argument as jsep.Expression, params);
    return (x) => -f(x);
  }
  if (node.type === "BinaryExpression") {
    const a = expression(node.left as jsep.Expression, params),
      b = expression(node.right as jsep.Expression, params);
    switch (node.operator) {
      case "+":
        return (x) => a(x) + b(x);
      case "-":
        return (x) => a(x) - b(x);
      case "*":
        return (x) => a(x) * b(x);
      case "/":
        return (x) => a(x) / b(x);
      case "**":
        return (x) => a(x) ** b(x);
    }
  }
  if (node.type === "CallExpression") {
    const call = node as jsep.CallExpression;
    const fn =
      call.callee.type === "Identifier" &&
      functions.get(call.callee.name as string);
    if (fn && call.arguments.length === 1) {
      const a = expression(call.arguments[0], params);
      return (x) => fn(a(x));
    }
  }
  throw Error("Use x, numbers, + − * / ^ and functions like sin(x).");
}
export function parsePlot(input: string, values: Record<string, number> = {}) {
  const tokens: string[] =
    input
      .replace(/^\s*(?:y|f\(x\))\s*=/, "")
      .replaceAll("²", "^2")
      .replaceAll("−", "-")
      .replaceAll("π", "pi")
      .match(
        /sin|cos|tan|log|exp|sqrt|abs|pi|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+|\*\*|\S/g,
      ) ?? [];
  // jsep binds unary minus more tightly than **. Group a signed power
  // explicitly, preserving parentheses in (-x)^2 and negative exponents.
  function powerEnd(i: number): number {
    if (tokens[i] === "-") return powerEnd(i + 1);
    if (functions.has(tokens[i])) i++;
    if (tokens[i] === "(") {
      let depth = 1;
      while (++i < tokens.length && depth) {
        if (tokens[i] === "(") depth++;
        if (tokens[i] === ")") depth--;
        if (!depth) break;
      }
    }
    return tokens[i + 1] === "^" || tokens[i + 1] === "**"
      ? powerEnd(i + 2)
      : i + 1;
  }
  for (let i = tokens.length - 1; i >= 0; i--) {
    if (
      tokens[i] !== "-" ||
      (i && !["(", "+", "-", "/", "*", "^", "**"].includes(tokens[i - 1]))
    )
      continue;
    const stop = powerEnd(i + 1);
    if (stop > i + 2 && stop <= tokens.length) {
      tokens.splice(stop, 0, ")");
      tokens.splice(i + 1, 0, "(");
    }
  }
  const params: Record<string, number> = {};
  let prev = "",
    source = "";
  for (const token of tokens) {
    if (
      /[a-z0-9.)]$/.test(prev) &&
      !functions.has(prev) &&
      /^[a-z0-9.(]/.test(token)
    )
      source += "*";
    if (/^[a-z]$/.test(token) && token !== "x" && token !== "e") {
      const v = values[token] ?? 1;
      if (!Number.isFinite(v)) throw Error("Use finite parameter values.");
      params[token] = v;
      source += token;
    } else source += token === "^" ? "**" : token;
    prev = token;
  }
  const tree = jsep(source);
  const f = expression(tree, params);
  return { params, f, tree };
}
// Serialize only nodes validated by expression(). Never splice user input into Python.
export function pythonPlot(input: string) {
  const { tree, params } = parsePlot(input);
  function emit(n: jsep.Expression): string {
    if (n.type === "Literal") return String(n.value);
    if (n.type === "Identifier") {
      const key = String(n.name);
      return Object.hasOwn(params, key)
        ? 'p["' + key + '"]'
        : key === "x"
          ? "x"
          : "np." + key;
    }
    if (n.type === "UnaryExpression")
      return "(-" + emit(n.argument as jsep.Expression) + ")";
    if (n.type === "BinaryExpression")
      return (
        "(" +
        emit(n.left as jsep.Expression) +
        String(n.operator) +
        emit(n.right as jsep.Expression) +
        ")"
      );
    const call = n as jsep.CallExpression;
    return "np." + call.callee.name + "(" + emit(call.arguments[0]) + ")";
  }
  return emit(tree);
}
export function segments(m: Settings) {
  if (m.formula?.startsWith("data:")) {
    const rows = m.formula
      .slice(5)
      .split(";")
      .map((pair) => pair.split(",").map((s) => (s.trim() ? Number(s) : NaN)));
    if (
      rows.length < 2 ||
      rows.length > 512 ||
      rows.some(
        (p) =>
          p.length !== 2 ||
          p.some((v) => !Number.isFinite(v)) ||
          Math.abs(p[0]) > m.horizontal! ||
          Math.abs(p[1]) > m.vertical!,
      )
    )
      throw Error("Use 2–512 x,y pairs within the axis limits.");
    return [rows];
  }
  const { f } = parsePlot(m.formula!, m.params);
  const rows: number[][][] = [],
    h = m.horizontal!,
    v = m.vertical!;
  let line: number[][] = [];
  for (let i = 0; i <= 256; i++) {
    const x =
        m.from === undefined && m.to === undefined
          ? h * (i / 128 - 1)
          : (m.from ?? -h) + (((m.to ?? h) - (m.from ?? -h)) * i) / 256,
      y = f(x);
    if (!Number.isFinite(y) || Math.abs(y) > v) {
      line = [];
      continue;
    }
    if (!line.length) rows.push(line);
    line.push([+x.toFixed(6), +y.toFixed(6)]);
  }
  return rows.filter((r) => r.length > 1);
}
export function equation(tex: string) {
  const commands =
    "frac dfrac tfrac sqrt sum int iint prod lim infty sin cos tan ln log exp cdot times div pm mp le ge leq geq neq approx equiv to rightarrow leftarrow Rightarrow left right big Big alpha beta gamma delta epsilon theta lambda mu nu xi pi rho sigma tau phi omega Delta Gamma Theta Lambda Sigma Phi Omega partial nabla vec hat bar dot ddot overline mathbb mathrm mathbf text quad qquad ldots cdots in subset forall exists cup cap perp ang".split(
      " ",
    );
  if (
    !/^[a-zA-Z0-9\\ {}_^=+*/().,!:|<>[\]'-]+$/.test(tex) ||
    tex.includes("^^") ||
    tex
      .replace(/\\([A-Za-z]+|[,! ])/g, (s, c) =>
        commands.includes(c) || c.length === 1 ? s.slice(1) : s,
      )
      .includes("\\")
  )
    throw Error("Use standard maths LaTeX without $ delimiters.");
  return katex.renderToString(tex, {
    throwOnError: true,
    trust: false,
    maxExpand: 100,
    maxSize: 8,
    displayMode: true,
    output: "html",
  });
}
export function checkMath(kind: string, m?: Settings) {
  if (!defaults(kind)) {
    if (m !== undefined) throw Error("Unexpected settings");
    return;
  }
  if (!m) throw Error("Missing settings");
  if (kind === "Equation" || kind === "Graph") {
    if (
      typeof m.formula !== "string" ||
      !m.formula.trim() ||
      m.formula.length >
        (kind === "Graph" && m.formula.startsWith("data:") ? 16000 : 160)
    )
      throw Error("Enter up to 160 characters.");
    if (kind === "Equation") {
      equation(m.formula);
      return;
    }
  }
  if (m.compareWith) {
    if (
      kind !== "Graph" ||
      m.formula?.startsWith("data:") ||
      m.compareWith.length > 160
    )
      throw Error("Use a comparison function up to 160 characters.");
    const names = parsePlot(m.formula!).params;
    if (
      Object.keys(parsePlot(m.compareWith).params).some(
        (key) => !(key in names),
      )
    )
      throw Error("Use x and parameters from the main function.");
  }
  const x = m.horizontal!,
    y = m.vertical!;
  if (!Number.isFinite(x) || !Number.isFinite(y))
    throw Error("Enter both components.");
  if (kind === "Vector") {
    if (Math.hypot(x, y) < 0.01 || Math.max(Math.abs(x), Math.abs(y)) > 100)
      throw Error("Use a nonzero vector with components within ±100.");
    return;
  }
  if (![x, y].every((n) => Number.isFinite(n) && n >= 1 && n <= 20))
    throw Error("Axis limits must be numbers from 1 to 20.");
  if (kind === "Graph") {
    const start = m.from ?? -x,
      stop = m.to ?? x;
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(stop) ||
      start >= stop ||
      start < -x ||
      stop > x
    )
      throw Error(
        "Keep the domain inside the horizontal limits, with start below end.",
      );
    for (const label of [m.xlabel, m.ylabel])
      if (
        label !== undefined &&
        (typeof label !== "string" || !label.trim() || label.length > 8)
      )
        throw Error("Enter 1–8 characters per label.");
  }
  if (
    m.point !== undefined &&
    (!Number.isFinite(m.point) ||
      m.point < (m.from ?? -x) ||
      m.point > (m.to ?? x))
  )
    throw Error("Point must be within the x limits.");
  if (kind === "Graph" && !segments(m).length)
    throw Error("No curve in view. Check the function and axis limits.");
}

// Split only at top-level operators. Fractions, scripts and delimiters remain intact.
export function terms(tex: string) {
  let depth = 0,
    start = 0;
  const parts: string[] = [];
  if (tex.includes("\left") || tex.includes("\right")) return [tex];
  for (let i = 0; i < tex.length; i++) {
    const c = tex[i];
    if ("({[".includes(c)) depth++;
    if (")}]".includes(c)) depth--;
    if (depth === 0 && "+-=".includes(c) && !["^", "_"].includes(tex[i - 1])) {
      parts.push(tex.slice(start, i).trim(), c);
      start = i + 1;
    }
  }
  parts.push(tex.slice(start).trim());
  const result = parts.filter(Boolean);
  try {
    result.forEach(equation);
    return result.length ? result : [tex];
  } catch {
    return [tex];
  }
}

// Find isolated crossings, rejecting discontinuities by checking the residual.
export function crossings(m: Settings) {
  if (!m.compareWith) return [];
  const f = parsePlot(m.formula!, m.params).f,
    g = parsePlot(m.compareWith, m.params).f;
  const lo = m.from ?? -m.horizontal!,
    hi = m.to ?? m.horizontal!,
    found: number[][] = [];
  let left = lo,
    dl = f(lo) - g(lo);
  for (let i = 1; i <= 256; i++) {
    const right = lo + ((hi - lo) * i) / 256,
      dr = f(right) - g(right);
    if (
      Number.isFinite(dl) &&
      Number.isFinite(dr) &&
      dl !== dr &&
      (dl === 0 || dl * dr < 0 || (i === 256 && dr === 0))
    ) {
      let a = left,
        b = right;
      for (let j = 0; j < 32; j++) {
        const mid = (a + b) / 2;
        if (dl * (f(mid) - g(mid)) <= 0) b = mid;
        else a = mid;
      }
      const x = (a + b) / 2,
        y = f(x);
      if (Math.abs(y) <= m.vertical! && Math.abs(y - g(x)) < 1e-6)
        found.push([x, y]);
    }
    left = right;
    dl = dr;
  }
  return found;
}
export function plotTex(input: string) {
  const { tree } = parsePlot(input);
  function write(n: jsep.Expression, min = 0): string {
    if (n.type === "Literal") return String(n.value);
    if (n.type === "Identifier")
      return n.name === "pi" ? "\\pi " : String(n.name);
    if (n.type === "UnaryExpression")
      return "-" + write(n.argument as jsep.Expression, 3);
    if (n.type === "CallExpression") {
      const call = n as jsep.CallExpression,
        fn = String(call.callee.name),
        a = write(call.arguments[0]);
      return fn === "sqrt"
        ? "\\sqrt{" + a + "}"
        : fn === "abs"
          ? "\\left|" + a + "\\right|"
          : "\\" + fn + "\\left(" + a + "\\right)";
    }
    const op = String(n.operator),
      l = n.left as jsep.Expression,
      r = n.right as jsep.Expression;
    if (op === "*" && l.type === "Literal" && l.value === 1)
      return write(r, min);
    if (op === "/" && r.type === "Literal" && r.value === 1)
      return write(l, min);
    if (op === "/") return "\\frac{" + write(l) + "}{" + write(r) + "}";
    if (op === "**") return "{" + write(l, 5) + "}^{" + write(r) + "}";
    const prec = op === "*" ? 2 : 1;
    const out =
      write(l, prec) +
      (op === "*" ? (r.type === "Literal" ? "\\cdot " : "\\,") : op) +
      write(r, prec + Number(op === "-"));
    return prec < min ? "\\left(" + out + "\\right)" : out;
  }
  return write(tree);
}
