import katex from "katex";
import type { Layer } from "./motion";
import { equation, type Settings } from "./maths";
export type Adjustment = {
  x: number;
  y: number;
  scale: number;
  opacity: number;
};
export const neutral: Adjustment = { x: 0, y: 0, scale: 1, opacity: 1 };
export type Atom = {
  start: number;
  end: number;
  text: string;
  role: string;
  group: number;
};
const memo = new Map<string, ReturnType<typeof parse>>();
function parse(tex: string) {
  equation(tex);
  const atoms: Atom[] = [];
  let pos = 0,
    group = 0;
  const groups: { role: string; start: number; end: number; ids: number[] }[] =
    [];
  function argument(role: string) {
    while (tex[pos] === " ") pos++;
    const first = atoms.length,
      begin = pos,
      braced = tex[pos] === "{";
    read(role, ++group);
    groups.push({
      role,
      start: begin + Number(braced),
      end: pos - Number(braced),
      ids: atoms.slice(first).map((_, i) => first + i),
    });
  }
  function read(role: string, g: number) {
    while (tex[pos] === " ") pos++;
    if (pos >= tex.length) return;
    if (tex[pos] === "{") {
      pos++;
      while (pos < tex.length) {
        while (tex[pos] === " ") pos++;
        if (tex[pos] === "}" || pos >= tex.length) break;
        read(role, g);
      }
      pos++;
      return;
    }
    const start = pos;
    const token = tex.slice(pos).match(/^\\(?:[A-Za-z]+|.)|^./)![0];
    pos += token.length;
    if (token === "^" || token === "_") {
      argument(token === "^" ? "Exponent" : "Subscript");
      return;
    }
    if (/^\\[dt]?frac$/.test(token)) {
      argument("Numerator");
      argument("Denominator");
      return;
    }
    if (token === "\\sqrt") {
      if (tex[pos] === "[") {
        const end = tex.indexOf("]", pos);
        if (end >= 0) pos = end + 1;
      }
      argument("Radicand");
      return;
    }
    if (["\\left", "\\right", "\\big", "\\Big"].includes(token)) {
      if (pos < tex.length) pos++;
      return;
    }
    if (
      /^\\(vec|bar|dot|ddot|hat|overline|mathrm|mathbb|mathbf|text)$/.test(
        token,
      )
    ) {
      while (tex[pos] === " ") pos++;
      if (tex[pos] === "{") {
        let n = 1;
        pos++;
        while (n && pos < tex.length) {
          const c = tex[pos++];
          if (c === "{") n++;
          if (c === "}") n--;
        }
      } else pos += tex.slice(pos).match(/^\\[A-Za-z]+|^./)?.[0].length ?? 0;
    }
    if (
      ["\\,", "\\!", "\\ ", "\\quad", "\\qquad"].includes(token) ||
      token.trim() === ""
    )
      return;
    atoms.push({
      start,
      end: pos,
      text: tex.slice(start, pos),
      role,
      group: g,
    });
  }
  while (pos < tex.length) read("Base", 0);
  let html = "",
    latex = "",
    last = 0;
  atoms.forEach(({ start, end, text }, i) => {
    const gap = tex.slice(last, start);
    html += gap + "{\\htmlData{part=" + i + "}{" + text + "}}";
    latex +=
      gap +
      "{\\special{dvisvgm:raw <g id='kin" +
      i +
      "'>}" +
      text +
      "\\special{dvisvgm:raw </g>}}";
    last = end;
  });
  const markup = katex.renderToString(html + tex.slice(last), {
    trust: (ctx) => ctx.command === "\\htmlData",
    strict: false,
    maxExpand: 500,
    maxSize: 8,
    displayMode: true,
    output: "html",
  });
  if (!atoms.length) throw Error("No selectable symbols.");
  return { atoms, groups, latex: latex + tex.slice(last), markup };
}
export function parts(tex: string) {
  if (!memo.has(tex)) {
    if (memo.size >= 128) memo.delete(memo.keys().next().value!);
    memo.set(tex, parse(tex));
  }
  return memo.get(tex)!;
}
export function hasParts(l: Layer) {
  return (
    l.kind === "Equation" &&
    !!(l.math?.parts || l.keys.some((k) => k.math?.parts))
  );
}
export function verifyParts(m: Settings) {
  const count = parts(m.formula!).atoms.length;
  for (const [id, p] of Object.entries(m.parts ?? {})) {
    if (
      !/^(0|[1-9]\d*)$/.test(id) ||
      +id >= count ||
      !p ||
      ![p.x, p.y, p.scale, p.opacity].every(Number.isFinite) ||
      Math.abs(p.x) > 20 ||
      Math.abs(p.y) > 20 ||
      p.scale < 0.1 ||
      p.scale > 5 ||
      p.opacity < 0 ||
      p.opacity > 1
    )
      throw Error("Invalid equation part");
  }
}
export function mixed(a: Settings, b: Settings, u: number) {
  const result: Record<number, Adjustment> = {};
  for (const i of new Set([
    ...Object.keys(a.parts ?? {}),
    ...Object.keys(b.parts ?? {}),
  ])) {
    const p = a.parts?.[+i] ?? neutral,
      q = b.parts?.[+i] ?? neutral;
    result[+i] = {
      x: p.x + (q.x - p.x) * u,
      y: p.y + (q.y - p.y) * u,
      scale: p.scale + (q.scale - p.scale) * u,
      opacity: p.opacity + (q.opacity - p.opacity) * u,
    };
  }
  return result;
}

// Offer a single exact rewrite. Never cancel unknown denominators or infer a domain.
export function simplify(tex: string) {
  const [lhs, ...rhs] = tex.split("=");
  const suffix = rhs.length ? "=" + rhs.join("=") : "";
  const expr = lhs.replace(/\s+/g, "");
  const fraction = expr.match(
    /^\\frac\{(\d+)(?:\^(?:\{(\d+)\}|(\d)))?\}\{(\d+)\}$/,
  );
  if (fraction) {
    const [, a, b, c, d] = fraction;
    let x = BigInt(a),
      y = BigInt(d);
    if (!y) return;
    if (b || c) {
      const exponent = Number(b ?? c);
      if (exponent > 12 || (!x && !exponent)) return;
      const next = "\\frac{" + x ** BigInt(exponent) + "}{" + y + "}" + suffix;
      return next.length <= 160 ? next : undefined;
    }
    if (x % y === 0n) return String(x / y) + suffix;
    let p = x,
      q = y;
    while (q) [p, q] = [q, p % q];
    if (p > 1n) return "\\frac{" + x / p + "}{" + y / p + "}" + suffix;
  }
  const sum = expr.match(/^(\d*)([A-Za-z])\+(\d*)\2$/);
  if (sum)
    return String(BigInt(sum[1] || 1) + BigInt(sum[3] || 1)) + sum[2] + suffix;
  const numbers = expr.match(/^(\d+)([+-])(\d+)$/);
  if (numbers)
    return (
      String(
        BigInt(numbers[1]) +
          (numbers[2] === "+" ? 1n : -1n) * BigInt(numbers[3]),
      ) + suffix
    );
}
