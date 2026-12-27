import test from "node:test";
import assert from "node:assert/strict";
import { solve } from "../src/solve";
import { parsePlot } from "../src/maths";
import { compile, decode } from "../src/motion";
import { quadratic } from "../src/quadratic";
import { tween } from "../src/mathTimeline";
test("Solve exact linear and factorable quadratic equations", () => {
  assert.deepEqual(solve("x² + x = 6"), [
    "x^2+x-6=0",
    "(x+3)(x-2)=0",
    "x=-3,\\quad x=2",
  ]);
  assert.equal(solve("2x+1=4").at(-1), "x=\\frac{3}{2}");
  for (const text of ["x^2=2", "x=x", "sin(x)=1", "x++1=5", "x^3=0"])
    assert.throws(() => solve(text));
});
test("Implicit products and named parameters round-trip with timing", () => {
  const p = parsePlot("y = a sin(bx + c)", { a: 2, b: 3, c: 0 });
  assert.equal(p.f(1), 2 * Math.sin(3));
  const board = quadratic();
  assert.deepEqual(decode(compile(board)), board);
  assert.equal(tween(board.layers[2], 60).m.params?.a, 0.75);
});
import { boundaries } from "../src/boundaries";
import { layer, retime } from "../src/motion";
import { mathKey, changeMath, blend } from "../src/mathTimeline";
import { pythonPlot } from "../src/maths";
test("Captions retain independent out frames and source boundaries", () => {
  const text = layer("Text", "#111111");
  text.outFrame = 120;
  const board = { layers: [text], bg: "#ffffff", end: 240 };
  const source = compile(board);
  assert.match(source, /layer.get\("outFrame",36001\)/);
  assert.deepEqual(decode(source), board);
  assert.equal(retime(board, 120).layers[0].outFrame, 60);
  assert.equal(boundaries(board, source)[0].frame, 0);
});
test("Parameter interpolation evaluates a changing function at intermediate frames", () => {
  const a = {
    formula: "a sin(bx+c)",
    params: { a: 1, b: 1, c: 0 },
    horizontal: 4,
    vertical: 4,
  };
  const b = { ...a, params: { a: 1, b: 3, c: 0 } };
  assert.equal(blend(a, b, 0.5)[0][160][1], +Math.sin(2).toFixed(6));
  assert.throws(() => pythonPlot("x.__class__"));
  assert.match(pythonPlot(a.formula), /np.sin/);
  const graph = quadratic().layers[2];
  const edited = changeMath(
    graph,
    0,
    { ...graph.math, params: { a: 2, b: -2, c: -1 } },
    false,
  );
  assert.deepEqual(edited.keys[1].math?.params, { a: 2, b: 1, c: 1 });
});
test("Solve produces editable math keys and preserves source timing", () => {
  let eq = layer("Equation", "#111111");
  eq.math = { formula: "x^2+x=6" };
  solve(eq.math.formula!).forEach((formula, i) => {
    eq = mathKey(eq, (i + 1) * 60, { formula });
  });
  const board = { layers: [eq], end: 240, bg: "#ffffff" };
  assert.deepEqual(decode(compile(board)), board);
  assert.deepEqual(
    boundaries(board, compile(board)).map((k) => k.frame),
    [0, 60, 120, 180],
  );
});
test("Signed powers and graph domains agree with the Python generator", () => {
  assert.equal(parsePlot("-x^2").f(3), -9);
  assert.equal(parsePlot("(-x)^2").f(3), 9);
  assert.equal(parsePlot("2/-x²").f(2), -0.5);
  assert.equal(parsePlot("x^-2").f(2), 0.25);
  assert.equal(pythonPlot("-x²"), "(-(x**2))");
  const b = quadratic();
  const g = b.layers[2];
  for (const k of g.keys)
    k.math = { ...k.math, from: -2, to: 2, grid: true, intercepts: true };
  const source = compile(b);
  assert.match(source, /ValueTracker\(v\)/);
  assert.deepEqual(decode(source), b);
});
import { tracebackLine } from "../src/boundaries";
test("Locate a mapped animation or traceback without running source", () => {
  const b = quadratic();
  const l = b.layers[2];
  const source = "g = graph()\nself.play(g.animate.shift(RIGHT))";
  assert.deepEqual(
    boundaries(b, source, {
      [l.id]: {
        expr: [4, 11],
        animations: { 120: [source.length, ["shift"]] },
      },
    }).map((k) => [k.line, k.frame]),
    [
      [0, 0],
      [1, 120],
    ],
  );
  assert.equal(
    tracebackLine(
      'File "C:\\work\\scene.py", line 22, in construct',
      "scene.py",
    ),
    22,
  );
  assert.equal(tracebackLine('File "other.py", line 5', "scene.py"), undefined);
});
import { crossings, checkMath } from "../src/maths";
test("Graph intersections follow parameters and reject apparent roots across poles", () => {
  const m = {
    formula: "ax^2",
    params: { a: 1 },
    horizontal: 4,
    vertical: 6,
    compareWith: "4",
  };
  const roots = crossings(m);
  assert.equal(roots.length, 2);
  assert.ok(Math.abs(roots[0][0] + 2) < 1e-7);
  assert.ok(Math.abs(crossings({ ...m, params: { a: 4 } })[1][0] - 1) < 1e-7);
  assert.deepEqual(
    crossings({ ...m, formula: "1/(x-0.13)", compareWith: "0" }),
    [],
  );
  assert.throws(() => checkMath("Graph", { ...m, compareWith: "b+x" }));
  const l = layer("Graph", "#15803d");
  l.math = m;
  const board = { end: 60, bg: "#ffffff", layers: [l] };
  assert.deepEqual(decode(compile(board)), board);
});
