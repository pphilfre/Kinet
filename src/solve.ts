function polynomial(text: string) {
  const c = [0, 0, 0];
  if (
    !/^[+-]?(?:\d{1,5}x?(?:\^2)?|x(?:\^2)?)(?:[+-](?:\d{1,5}x?(?:\^2)?|x(?:\^2)?))*$/.test(
      text,
    )
  )
    throw Error("Use integer terms like x^2 + x = 6.");
  for (const [term] of text.matchAll(/[+-]?[^+-]+/g)) {
    const match = /^([+-]?)(\d*)(x(?:\^2)?)?$/.exec(term);
    if (!match) throw Error("Unsupported power.");
    c[match[3] === "x^2" ? 2 : match[3] ? 1 : 0] +=
      (match[1] === "-" ? -1 : 1) * Number(match[2] || 1);
  }
  return c;
}
function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : Math.abs(a);
}
function root(n: number, d: number) {
  const g = gcd(n, d) * Math.sign(d);
  return { n: n / g, d: d / g };
}
function show({ n, d }: ReturnType<typeof root>) {
  return d === 1 ? String(n) : "\\frac{" + n + "}{" + d + "}";
}
const coef = (v: number) => (v === 1 ? "" : v === -1 ? "-" : String(v));
const signed = (n: number) => (n > 0 ? "+" + n : n ? String(n) : "");
export function solve(input: string) {
  if (/\d\s+\d/.test(input))
    throw Error("Use an explicit operator between numbers.");
  const sides = input
    .replaceAll("²", "^2")
    .replaceAll("^{2}", "^2")
    .replaceAll("−", "-")
    .replace(/\s+/g, "")
    .split("=");
  if (sides.length !== 2) throw Error("Enter an equality in x.");
  const right = polynomial(sides[1]);
  const [c, b, a] = polynomial(sides[0]).map((n, i) => n - right[i]);
  if (!a) {
    if (!b) throw Error("No unique solution.");
    return [...new Set([coef(b) + "x=" + -c, "x=" + show(root(-c, b))])];
  }
  const disc = b * b - 4 * a * c,
    s = Math.sqrt(disc);
  if (!Number.isSafeInteger(disc) || !Number.isInteger(s))
    throw Error("This quadratic does not factor over the rationals.");
  const roots = [root(-b - s, 2 * a), root(-b + s, 2 * a)];
  return [
    coef(a) +
      "x^2" +
      (b ? (b > 0 ? "+" : "") + coef(b) + "x" : "") +
      signed(c) +
      "=0",
    roots.map((r) => "(" + coef(r.d) + "x" + signed(-r.n) + ")").join("") +
      "=0",
    [...new Set(roots.map((r) => "x=" + show(r)))].join(",\\quad "),
  ];
}
