import assert from "node:assert/strict";
import test from "node:test";
import { layer, compile, decode } from "../src/motion.ts";
import { transformGroup } from "../src/groups.ts";
test("group transforms rotate and scale children around the active object", () => {
  const anchor = layer("Circle", "#ffffff", 500, 400, 100);
  const target = layer("Circle", "#ffffff", 600, 400, 200);
  target.keys[0].angle = 90;
  const child = layer("Box", "#ff0000", 600, 400, 80);
  child.groups = ["Group 2", "Group 1"];
  const result = transformGroup(child, anchor, target, 30, true);
  assert.deepEqual(result.keys[0], child.keys[0]);
  const k = result.keys[1];
  assert.equal(k.x, 600);
  assert.equal(k.y, 600);
  assert.equal(k.size, 160);
  assert.equal(k.frame, 30);
  assert.equal(k.angle, 90);
  assert.deepEqual(
    decode(compile({ bg: "#000000", end: 120, layers: [result] }))?.layers[0]
      .groups,
    child.groups,
  );
});
test("native write persists through a generated Python round trip", () => {
  const eq = layer("Equation", "#ffffff");
  eq.intro = "Write";
  eq.keys.push({ ...eq.keys[0], frame: 90 });
  const src = compile({ bg: "#000000", end: 120, layers: [eq] });
  assert.match(src, /animation\.interpolate/);
  assert.equal(decode(src)?.layers[0].intro, "Write");
});
