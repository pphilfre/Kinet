import test from "node:test";
import assert from "node:assert/strict";
import { check } from "../src/model";
const src = (path: string, id = "a") => ({
  id,
  path,
  source: "from manim import *",
});
test("supports importable project modules", () => {
  const w = { name: "Demo", files: [src("main.py"), src("lib/axes.py", "b")] };
  assert.deepEqual(check(w), w);
});
test("rejects ambiguous file IDs and case aliases", () => {
  for (const file of [src("lib.py"), src("MAIN.py", "b")])
    assert.throws(() => check({ name: "Demo", files: [src("main.py"), file] }));
});
test("keeps every module under the render directory", () => {
  for (const path of [
    "../a.py",
    "/a.py",
    "C:/a.py",
    "x\\a.py",
    "AUX.py",
    "test.cmd",
    "bin/../scene.py",
  ])
    assert.throws(() => check({ name: "Demo", files: [src(path)] }));
});
