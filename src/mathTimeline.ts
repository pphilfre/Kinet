import { mixed, verifyParts, hasParts } from "./parts";
import { curves, insert, sample, type Layer } from "./motion";
import { segments, checkMath, defaults, type Settings } from "./maths";

export function stops(l: Layer) {
  return l.keys
    .filter((k, i) => !i || k.math)
    .map((k) => ({ ...k, math: k.math ?? l.math! }));
}
export function tween(l: Layer, frame: number) {
  const keys = stops(l);
  const i = keys.findLastIndex((k) => k.frame <= frame);
  const a = keys[Math.max(i, 0)],
    b = keys[i + 1] ?? a;
  const t = a === b ? 0 : (frame - a.frame) / (b.frame - a.frame);
  const u = [t * t * (3 - 2 * t), t, t * t, t * (2 - t), 0][
    curves.indexOf(a.ease)
  ];
  const m = { ...a.math };
  if (a.math.params && a.math.formula === b.math.formula)
    m.params = Object.fromEntries(
      Object.entries(a.math.params).map(([k, v]) => [
        k,
        v + u * ((b.math.params?.[k] ?? v) - v),
      ]),
    );
  for (const prop of ["horizontal", "vertical"] as const)
    if (m[prop] != null)
      m[prop] = +(m[prop] + u * (b.math[prop]! - m[prop])).toFixed(6);
  if (
    u &&
    a.math.formula?.startsWith("data:") &&
    b.math.formula?.startsWith("data:")
  ) {
    m.formula =
      "data:" +
      blend(a.math, b.math, u)[0]
        .map((row) => row.map((n) => +n.toFixed(6)).join(","))
        .join(";");
  }
  if (a.math.formula === b.math.formula && (a.math.parts || b.math.parts))
    m.parts = mixed(a.math, b.math, u);
  return { m, a: a.math, b: b.math, u };
}
export function mathKey(l: Layer, frame: number, m: Settings) {
  if (l.kind === "Equation" && (hasParts(l) || m.parts)) {
    if (tween(l, frame).m.formula !== m.formula) m = { ...m, parts: {} };
    verifyParts(m);
  }
  checkMath(l.kind, m);
  const keys = insert(l.keys, { ...sample(l.keys, frame), math: m });
  return { ...l, keys, math: keys[0].math ?? l.math };
}
export function changeMath(
  l: Layer,
  frame: number,
  m: Settings,
  animate: boolean,
) {
  if (animate) return mathKey(l, frame, m);
  const before = tween(l, frame).m;
  const patch = Object.fromEntries(
    Object.entries(m).filter(([k, v]) => before[k as keyof Settings] !== v),
  );
  const edit = (s: Settings) => {
    const next = { ...s, ...patch };
    if (
      patch.params &&
      before.params &&
      s.params &&
      before.formula === s.formula &&
      m.formula === before.formula
    ) {
      next.params = { ...s.params };
      for (const [key, value] of Object.entries(m.params!))
        if (value !== before.params[key]) next.params[key] = value;
    }
    if (hasParts(l)) {
      if (next.formula !== s.formula) next.parts = {};
      verifyParts(next);
    }
    checkMath(l.kind, next);
    return next;
  };
  return {
    ...l,
    math: edit(l.math!),
    keys: l.keys.map((k) => (k.math ? { ...k, math: edit(k.math) } : k)),
  };
}

// Resample corresponding paths to the same point count in axis coordinates.
const cache = new WeakMap<Settings, number[][][]>();
export function paths(m: Settings) {
  const old = cache.get(m);
  if (old) return old;
  const result = segments(m);
  cache.set(m, result);
  return result;
}
export function blend(a: Settings, b: Settings, u: number) {
  if (a.formula === b.formula && a.params && b.params && u) {
    const params = Object.fromEntries(
      Object.entries(a.params).map(([k, v]) => [
        k,
        v + u * ((b.params?.[k] ?? v) - v),
      ]),
    );
    return segments({
      ...a,
      params,
      horizontal: a.horizontal! + u * (b.horizontal! - a.horizontal!),
      vertical: a.vertical! + u * (b.vertical! - a.vertical!),
    });
  }
  const left = paths(a),
    right = paths(b);
  if (left === right || !u) return left;
  return Array.from({ length: Math.max(left.length, right.length) }, (_, i) => {
    const p = left[i] ?? [right[i][0]],
      q = right[i] ?? [left[i][0]];
    const count = Math.max(p.length, q.length);
    function at(row: number[][], j: number, d: number) {
      const v = (j * (row.length - 1)) / (count - 1),
        k = Math.floor(v);
      return row[k][d] + (v - k) * ((row[k + 1] ?? row[k])[d] - row[k][d]);
    }
    return Array.from({ length: count }, (_, j) =>
      [0, 1].map((d) => (1 - u) * at(p, j, d) + u * at(q, j, d)),
    );
  });
}

export function parseDrop(text: string, filename: string, target?: Layer) {
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!lines.length) throw Error("Drop LaTeX, a function or an x,y table.");
  const csv =
    /\.csv$/i.test(filename) ||
    (!/\.tex$/i.test(filename) &&
      (!target || target.kind === "Graph") &&
      lines.length > 1 &&
      lines[0].match(/^(?:x|[-+.0-9eE]+)\s*[,\t]/i));
  const kind = target?.kind ?? (csv ? "Graph" : "Equation");
  const base = defaults(kind);
  if (!base) throw Error("Drop on a maths track or the canvas.");
  let values: Settings[];
  if (csv) {
    if (kind !== "Graph") throw Error("Drop data on a graph track.");
    const rows = lines.map((s) =>
      s.split(/[,\t]/).map((v) => (v.trim() ? Number(v) : NaN)),
    );
    if (/^x\s*[,\t]/i.test(lines[0])) rows.shift();
    if (
      rows.length < 2 ||
      rows.length > 512 ||
      rows[0].length < 2 ||
      rows.some(
        (row) => row.length !== rows[0].length || !row.every(Number.isFinite),
      )
    )
      throw Error(
        "Expected 2–512 rows of x,y values. Optional header starts with x.",
      );
    const horizontal = Math.max(
      1,
      ...rows.map((r) => Math.ceil(Math.abs(r[0]))),
    );
    const vertical = Math.max(
      1,
      ...rows.map((r) => Math.ceil(Math.max(...r.slice(1).map(Math.abs)))),
    );
    values = rows[0].slice(1).map((_, i) => ({
      horizontal,
      vertical,
      formula: "data:" + rows.map((r) => [r[0], r[i + 1]].join(",")).join(";"),
    }));
  } else {
    values = lines.map((line) => {
      if (kind === "Vector" || kind === "Axes") {
        const pair = line.split(/[,\s]+/).map(Number);
        if (pair.length !== 2) throw Error("Use one x,y pair per line.");
        return { horizontal: pair[0], vertical: pair[1] };
      }
      return {
        ...(target?.math ?? base),
        formula: line.replace(/^\$+|\$+$/g, ""),
      };
    });
  }
  if (values.length > 40) throw Error("Import up to 40 steps at once.");
  values.forEach((m) => checkMath(kind, m));
  return { kind, values };
}
