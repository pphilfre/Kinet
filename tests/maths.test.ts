import test from "node:test";
import assert from "node:assert/strict";
import { checkMath, segments } from "../src/maths";
import { compile, decode, layer, sample } from "../src/motion";

test("Math layers preserve settings, draw keys and native Manim output", () => {
  const graph = layer("Graph", "#ffffff");
  graph.keys[0].draw = 0;
  graph.keys.push({ ...graph.keys[0], draw: 100, frame: 60 });
  assert.equal(sample(graph.keys, 30).draw, 50);
  const b = {
    end: 120,
    bg: "#000000",
    layers: [
      graph,
      layer("Equation", "#ffffff"),
      layer("Axes", "#ffffff"),
      layer("Vector", "#ffffff"),
    ],
  };
  const source = compile(b);
  for (const call of ["MathTex(", "Axes(", "Vector(", "plot_line_graph("])
    assert.ok(source.includes(call));
  assert.deepEqual(decode(source), b);
});
test("Reject unsupported expressions, invalid ranges and TeX commands", () => {
  for (const formula of ["window.open(x)", "x=1", "sqrt(-1)", "x[0]"])
    assert.throws(() =>
      checkMath("Graph", { formula, horizontal: 4, vertical: 3 }),
    );
  assert.throws(() => checkMath("Equation", { formula: "\\input{file}" }));
  assert.throws(() => checkMath("Axes", { horizontal: 0, vertical: 3 }));
  assert.throws(() => checkMath("Vector", { horizontal: 0, vertical: 0 }));
  assert.equal(
    segments({ formula: "1/x", horizontal: 4, vertical: 3 }).length,
    2,
  );
});

import {
  changeMath,
  mathKey,
  parseDrop,
  tween,
  blend,
} from "../src/mathTimeline";
import { insert } from "../src/motion";
import { terms } from "../src/maths";

test("Math transitions survive pose-only keys, source reload and hold easing", () => {
  const v = layer("Vector", "#abcdef");
  const moved = mathKey(v, 60, { horizontal: 5, vertical: 8 });
  moved.keys = insert(moved.keys, { ...sample(moved.keys, 20), x: 75 });
  const b = { end: 120, bg: "#123456", layers: [moved] };
  assert.deepEqual(decode(compile(b)), b);
  assert.deepEqual(tween(moved, 30).m, { horizontal: 4, vertical: 5 });
  const designed = changeMath(moved, 30, { horizontal: 7, vertical: 5 }, false);
  assert.equal(tween(designed, 0).m.horizontal, 7);
  assert.equal(tween(designed, 60).m.vertical, 8);
  moved.keys[0].ease = "Hold";
  assert.equal(tween(moved, 59).m.horizontal, 3);
  assert.equal(tween(moved, 60).m.horizontal, 5);
});
test("CSV columns form ordered curves and TeX keeps grouped expressions", () => {
  const data = parseDrop("x,a,b\n-1,1,3\n1,2,4", "values.csv");
  assert.equal(data.kind, "Graph");
  assert.deepEqual(blend(data.values[0], data.values[1], 0.5), [
    [
      [-1, 2],
      [1, 3],
    ],
  ]);
  assert.throws(() => parseDrop("x,y\n1,\n2,4", "values.csv"));
  assert.throws(() => parseDrop("x,y\n1,0\n2,999", "values.csv"));
  assert.deepEqual(terms("x+\\frac{a+b}{c}=2"), [
    "x",
    "+",
    "\\frac{a+b}{c}",
    "=",
    "2",
  ]);
  assert.equal(parseDrop("x=2\nx+1=3", "steps.tex").values.length, 2);
});
