import test from "node:test";
import assert from "node:assert/strict";
import {
  retime,
  compile,
  decode,
  starterBoard,
  layer,
  insert,
  sample,
  curves,
} from "../src/motion";
test("canonical motion source is lossless and custom Python needs AST inspection", () => {
  const b = starterBoard();
  const text = layer("Text", "#ffffff");
  text.name = 'λ "hello" ' + String.fromCharCode(92) + "theta";
  b.layers.push(text);
  const source = compile(b);
  assert.deepEqual(decode(source), b);
  assert.equal(decode(source + "# custom"), null);
  assert.equal(decode("# Kinet motion v1 {}"), null);
});
test("invalid boards cannot enter the canvas", () => {
  const b = starterBoard();
  b.layers[0].keys.reverse();
  assert.equal(decode(compile(b)), null);
  assert.equal(decode(compile({ ...starterBoard(), end: -1 })), null);
});
test("pose keys replace in place and interpolate with outgoing easing", () => {
  const k = layer("Box", "#ffffff", 0).keys[0];
  const keys = insert([{ ...k, frame: 20, x: 100 }], { ...k, frame: 4 });
  assert.equal(sample(keys, 0).x, 0);
  assert.equal(sample(keys, 21).x, 100);
  for (const [i, ease] of curves.entries()) {
    const changed = insert(keys, { ...keys[0], ease });
    assert.equal(changed.length, 2);
    assert.equal(sample(changed, 8).x, [15.625, 25, 6.25, 43.75, 0][i]);
    assert.equal(sample(changed, 20).x, 100);
  }
});

test("retiming keeps ordered keys, including under extreme compression", () => {
  const b = starterBoard();
  for (const end of [1, 57, 360, 18000]) {
    const result = retime(b, end);
    assert.equal(result.end, Math.max(end, 24));
    assert.deepEqual(decode(compile(result)), result);
    for (const [i, l] of result.layers.entries()) {
      assert.equal(l.keys.length, b.layers[i].keys.length);
      assert.equal(l.keys.at(-1)?.frame, result.end);
    }
  }
});

test("graph area colour survives compilation and is validated separately", () => {
  const graph = layer("Graph", "#abcdef");
  const b = { ...starterBoard(), layers: [graph] };
  const plain = compile(b);
  graph.fill = "#3651aa";
  const source = compile(b);
  assert.match(source, /fill_color=layer\["fill"\]/);
  assert.deepEqual(decode(source), b);
  assert.equal(decode(plain)?.layers[0].fill, undefined);
  graph.fill = "invalid";
  assert.equal(decode(compile(b)), null);
});
