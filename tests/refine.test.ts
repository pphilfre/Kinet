import { test } from "node:test";
import assert from "node:assert/strict";
import { compile, decode, layer } from "../src/motion";
import { plotTex, equation } from "../src/maths";
import { captureSource } from "../src/capture";
test("graph expressions render as math with stacked fractions", () => {
  const tex = plotTex("sin(1*x)/1+sin(3*x)/3+sin(5*x)/5+sin(7*x)/7");
  assert.equal(tex.match(/\\frac/g)?.length, 3);
  assert.ok(!tex.includes("*"));
  assert.match(equation(tex), /katex/);
});
test("portrait and square preserve dimensions on reopen", () => {
  for (const aspect of ["9:16", "1:1"] as const) {
    const source = compile({
      aspect,
      end: 60,
      bg: "#111111",
      layers: [layer("Circle", "#123456")],
    });
    assert.equal(decode(source)?.aspect, aspect);
    assert.match(source, /config.frame_height \/ 720/);
  }
});
test("object capture takes the initialized chessboard before position offsets", () => {
  const src = "        board.initialize_board()";
  const scene = captureSource(
    src +
      "\n        board.shift([1, 0, 0])  # Kinet position\n        self.add(board)",
    {
      height: 8,
      objects: [
        {
          var: "board",
          kind: "ChessBoard",
          group: "ChessBoard",
          layers: [],
          pad: "        ",
          at: src.length,
          x: 0,
          y: 0,
          scale: 1,
        },
      ],
    },
    ["board"],
  );
  assert.ok(scene.includes("initialize_board()"));
  assert.ok(!scene.includes("board.shift"));
  assert.ok(scene.indexOf("return") < scene.indexOf("self.add(board)"));
});
