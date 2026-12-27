import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { evaluate, prepareRedraw } from "../src/redraw";
import { existsSync, readFileSync } from "node:fs";
import { compile, layer, validBoard } from "../src/motion";
import {
  translate,
  refreshRenderer,
  changeControl,
  type Link,
} from "../src/translation";

// Exercise the same AST protocol used by both the browser and desktop.
function inspect(
  source: string,
  selected = "",
  modules?: Record<string, string>,
): Link {
  const python =
    [
      "src-tauri/runtime/python.exe",
      ".venv/Scripts/python.exe",
      ".venv/bin/python",
    ].find((p) => existsSync(p)) || "python3";
  const result = spawnSync(
    python,
    ["-B", "-X", "utf8", "runner/inspect_scene.py"],
    {
      input: JSON.stringify({ source, selected, modules }),
      encoding: "utf8",
    },
  );
  assert.equal(result.status, 0, result.stderr);
  const response = JSON.parse(result.stdout);
  assert.ok(!response.error, response.error);
  for (const l of response.board.layers) if (l.redraw) prepareRedraw(l);
  assert.ok(validBoard(response.board));
  return { ...response, source };
}

const source = `import manimgx as m
# 🎬 Keep me
class First(m.Scene):
    def construct(self):
        self.add(m.Square())

class Second(m.Scene):
    def construct(self):
        circ = m.Circle(color=m.BLUE).shift(m.LEFT)  # anchor
        self.add(circ)
        self.play(circ.animate.shift(2*m.RIGHT), rate_func=m.linear)
        self.wait(.5)
`;

test("patch only the selected class and animation endpoint, including UTF-16 offsets", () => {
  const link = inspect(source.replaceAll("\n", "\r\n"), "Second");
  const next = structuredClone(link.board);
  assert.equal(next.end, 90);
  const circle = next.layers[0];
  assert.equal(circle.keys[0].ease, "Linear");
  circle.color = "#00ffff";
  circle.keys[1].x = 910;
  const edited = translate(link, next);
  assert.ok(
    edited.includes('m.Circle(color="#00ffff").shift(m.LEFT)  # anchor'),
  );
  assert.ok(
    edited.includes("circ.animate.shift(2*m.RIGHT).move_to([3, 0, 0])"),
  );
  assert.ok(edited.startsWith(link.source.split("class Second")[0]));
  assert.deepEqual(inspect(edited, "Second").board, next);
  assert.equal(translate(link, link.board), link.source);
});

test("a new track keeps the original method and round trips all keyframes", () => {
  const link = inspect(source, "Second");
  const next = structuredClone(link.board);
  next.layers.push(layer("Text", "#ffff00"));
  const edited = translate(link, next);
  assert.ok(edited.includes("def _kinet_original_construct(self)"));
  const again = inspect(edited, "Second");
  assert.deepEqual(again.board, next);
  next.layers[1].name = "False, True, None and 🧭";
  assert.deepEqual(inspect(translate(again, next), "Second").board, next);
});

test("Python DATA edits refresh graph samples without erasing unrelated Python", () => {
  const graph = layer("Graph", "#998877");
  const original = compile({ bg: "#242424", end: 60, layers: [graph] });
  const edited = original.replace("sin(x)", "cos(x)") + "\n# after scene\n";
  const link = inspect(edited);
  assert.equal(link.board.layers[0].math?.formula, "cos(x)");
  const refreshed = refreshRenderer(link);
  assert.notEqual(refreshed, edited);
  assert.equal(refreshed, compile(link.board) + "\n# after scene\n");
  const custom = inspect(
    edited.replace("unit = config.frame_width / 1280", "unit = 1"),
  );
  assert.equal(refreshRenderer(custom), custom.source);
  assert.throws(
    () => translate(custom, { ...custom.board, end: 90 }),
    /renderer was edited/,
  );
});

test("partial Python stays intact when a structural edit cannot be represented", () => {
  const link = inspect(
    source + "        for i in range(3): self.wait(i)\n",
    "Second",
  );
  assert.ok(link.warnings.length);
  assert.throws(
    () => translate(link, { ...link.board, end: 250 }),
    /unsupported Python/,
  );
});

const fourier = readFileSync("tests/fixtures/fourier.py", "utf8");
function at(link: Link, name: string, frame: number) {
  return evaluate(
    link.board.layers.find((l) => l.name === name)!.redraw!,
    frame,
  );
}
function close(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-6, actual + " != " + expected);
}

test("Fourier tracker drives all redraw callbacks, axes, title and final hold", () => {
  const link = inspect(fourier);
  assert.deepEqual(link.warnings, []);
  assert.equal(link.board.end, 1242);
  assert.equal(link.board.bg, "#0d1220");
  const layers = link.board.layers;
  assert.equal(layers.length, 9);
  assert.equal(layers[0].name, "Fourier Series");
  assert.ok(layers[0].keys[0].y < 70);
  assert.ok(layers[1].keys[0].y > 100 && layers[1].keys[0].y < 130);
  assert.ok(layers[2].keys[0].y > 600);
  assert.equal(layers[4].strokeWidth, 2.4);
  assert.deepEqual(
    layers[3].keys.map((k) => k.frame),
    [72, 162, 1122],
  );
  assert.deepEqual(
    layers[6].keys.map((k) => k.frame),
    [162, 1122],
  );
  for (const frame of [162, 255, 466, 690, 800, 1122, 1242]) {
    const wheels = at(link, "wheels", frame),
      wave = at(link, "wave", frame)[0],
      line = at(link, "connector", frame)[0],
      dot = at(link, "endpoint", frame)[0];
    assert.equal(wheels.length, 21);
    assert.equal(wave.points.length, 400);
    assert.equal(line.color, "#55e6d9");
    close(line.dash, 7.2);
    const t = 4 * Math.PI * Math.min(1, (frame - 162) / 960);
    let x = 640 - 3.8 * 90,
      y = 360;
    for (let i = 0; i < 7; i++) {
      const k = 2 * i + 1,
        r = (1.4 * 90 * 4) / (Math.PI * k);
      const circle = wheels[3 * i],
        v = wheels[3 * i + 1];
      close(circle.radius, r);
      close(circle.points[0][0], x);
      close(circle.points[0][1], y);
      x += r * Math.cos(k * t);
      y -= r * Math.sin(k * t);
      close(v.points[1][0], x);
      close(v.points[1][1], y);
    }
    close(dot.points[0][0], x);
    close(dot.points[0][1], y);
    assert.deepEqual(line.points[0], dot.points[0]);
    close(line.points[1][0], 568);
    close(line.points[1][1], y);
    close(wave.points[0][1], y);
    close(wave.points.at(-1)![0], 568 + 99 * Math.min(t, Math.PI * 2));
  }
});

test("Fourier inspector and direct manipulation patch the live functions and re-import", () => {
  const link = inspect(fourier);
  const param = (name: string) =>
    link.plan.parameters!.find((p) => p.name === name)!;
  const edited = translate(link, link.board, [param("N"), "3"]);
  assert.equal(edited, fourier.replace("N = 7", "N = 3"));
  assert.equal(at(inspect(edited), "wheels", 466).length, 9);
  const shifted = structuredClone(link.board);
  for (const layer of shifted.layers.filter(
    (l) => l.name === "wheels" || l.name === "endpoint",
  )) {
    for (const k of layer.keys) {
      k.x += 90;
      k.y -= 45;
    }
  }
  const combined = translate(link, shifted, [param("Duration (s)"), "8"]);
  assert.ok(
    combined.includes("always_redraw(lambda: epicycles().shift([1, 0.5, 0]))"),
  );
  assert.ok(combined.includes("def positions(t):"));
  assert.ok(!combined.includes("_kinet_original_construct"));
  const reloaded = inspect(combined);
  assert.deepEqual(reloaded.warnings, []);
  assert.equal(reloaded.board.end, 762);
  for (const name of ["wheels", "endpoint"]) {
    const a = at(link, name, 466)[0].points[0],
      b = at(reloaded, name, 314)[0].points[0];
    close(b[0] - a[0], 90);
    close(b[1] - a[1], -45);
  }
  const changed = structuredClone(link.board);
  changed.layers[6].color = "#ff3300";
  for (const k of changed.layers[6].keys) {
    k.size *= 0.8;
    k.angle = 30;
  }
  const transformed = inspect(translate(link, changed));
  assert.deepEqual(transformed.warnings, []);
  assert.equal(at(transformed, "wave", 466)[0].color, "#ff3300");
  shifted.layers.pop();
  assert.throws(() => translate(link, shifted), /redraw callbacks/);
});

test("Unsupported helpers remain in Python with a partial status", () => {
  const code = fourier.replace(
    "points = [origin.copy()]",
    "raise RuntimeError('do not execute')",
  );
  const link = inspect(code);
  assert.ok(link.warnings.some((w) => w.includes("Unsupported redraw")));
  assert.equal(at(link, "wave", 466)[0].points.length, 400);
  assert.equal(translate(link, link.board), code);
});

test("Multiple tracker segments work for a separate inline scene", () => {
  const link = inspect(`from manimgx import *
class Slider(Scene):
    def construct(self):
        x = ValueTracker(-1)
        ball = always_redraw(lambda: Dot([x.get_value(), 0, 0], color=RED))
        self.add(ball)
        self.play(x.animate.set_value(1), run_time=2, rate_func=linear)
        self.wait()
        self.play(x.animate.increment_value(2), run_time=1, rate_func=linear)
`);
  assert.deepEqual(link.warnings, []);
  for (const [t, x] of [
    [0, 550],
    [60, 640],
    [120, 730],
    [159, 730],
    [210, 820],
    [240, 910],
  ]) {
    close(at(link, "ball", t)[0].points[0][0], x);
  }
});

import { lessons } from "../src/lessons";

test("bundled lessons keep their objects and motion across Python generation", () => {
  for (const [id, count] of Object.entries({
    fields: 2,
    euler: 14,
    arc: 3,
    complex: 3,
    fourier: 1,
  })) {
    const link = inspect(lessons[id].files[0].source);
    const { layers } = link.board;
    assert.equal(layers.length, count, id + " " + link.warnings.join(", "));
    if (id !== "fields") assert.deepEqual(link.warnings, []);
    if (id === "arc") {
      const dot = layers[2];
      assert.equal(dot.keys[30].x, 640);
      assert.ok(dot.keys[30].y < 210);
      assert.equal(dot.keys.at(-1)!.x, 1090);
    }
    if (id === "complex") assert.equal(layers[2].keys[30].x, 527.5);
    if (id === "fields") assert.ok(layers[0].contours!.length >= 90);
    if (id === "euler") assert.equal(layers[2].contours![0].length, 11);
    const generated = compile(link.board);
    assert.deepEqual(inspect(generated).board, link.board);
  }
});

test("custom shapes preserve geometry, local source and styles", () => {
  const link = inspect(`from manim import *
class Shapes(Scene):
    def construct(self):
        a=Polygon(LEFT, UP, 2*RIGHT, fill_opacity=.4, stroke_width=3)
        self.add(a, RegularPolygon(7), Arc(), Sector(), RoundedRectangle(), DashedLine(), DoubleArrow(), CubicBezier(LEFT,UP,DOWN,RIGHT))
`);
  assert.deepEqual(link.warnings, []);
  const next = structuredClone(link.board);
  assert.equal(next.layers.length, 8);
  assert.equal(next.layers[1].contours![0].length, 7);
  next.layers[0].keys[0].x += 90;
  const patched = translate(link, next);
  assert.match(patched, /Polygon\(LEFT.*\.move_to/);
  assert.deepEqual(inspect(patched).board, next);
  assert.deepEqual(inspect(compile(next)).board, next);
});

test("trapezoidal rule reads sibling helpers while edits stay in the scene", () => {
  const source = readFileSync("examples/area.py", "utf8");
  const modules = { graphs: readFileSync("examples/graphs.py", "utf8") };
  const link = inspect(source, "Trapezoids", modules);
  assert.equal(link.board.end, 1500);
  assert.equal(
    link.board.layers.filter((l) => l.name === "Polygon").length,
    12,
  );
  assert.ok(
    link.board.layers.some((l) => l.math?.formula?.includes("1.727222")),
  );
  assert.ok(link.board.layers.some((l) => l.math?.formula?.includes("4.00")));
  const next = structuredClone(link.board);
  next.layers.find((l) => l.name === "axes")!.color = "#123456";
  const edited = translate(link, next);
  assert.equal(
    edited,
    source.replace(
      "axes = area_axes()",
      'axes = area_axes().set_color("#123456")',
    ),
  );
  assert.deepEqual(inspect(edited, "Trapezoids", modules).board, next);
});

test("orbit keeps the live radius attached to the moving point", () => {
  const link = inspect(readFileSync("examples/orbit.py", "utf8"));
  assert.deepEqual(link.warnings, []);
  const radius = link.board.layers.find((l) => l.redraw)!;
  for (const frame of [60, 120, 180, 240, 300]) {
    const point = link.board.layers[1].keys.find((k) => k.frame === frame)!;
    const end = evaluate(radius.redraw!, frame)[0].points[1];
    assert.ok(Math.hypot(point.x - end[0], point.y - end[1]) < 0.001);
  }
});

test("Studio path presets round-trip with animated poses and stroke edits", () => {
  const layers = (
    [
      "Arc",
      "Sector",
      "Rounded rectangle",
      "Dashed line",
      "Double arrow",
      "Polygon",
      "Cubic Bézier",
    ] as const
  ).map((k) => layer(k, "#fea321"));
  const link = inspect(compile({ layers, bg: "#000000", end: 120 }));
  const next = structuredClone(link.board);
  next.layers[0].keys.push({ ...next.layers[0].keys[0], frame: 90, x: 440 });
  next.layers[1].fillAlpha = 0.65;
  assert.deepEqual(inspect(translate(link, next)).board, next);
});

test("outline and fill edits preserve handwritten constructors", () => {
  const link = inspect(`from manim import *
class Design(Scene):
    def construct(self):
        self.add(RoundedRectangle(width=3, height=1)) # keep
`);
  const next = structuredClone(link.board);
  next.layers[0].strokeWidth = 3;
  next.layers[0].fillAlpha = 0.25;
  const edited = translate(link, next);
  assert.match(
    edited,
    /\.set_stroke\(width=5\)\.set_fill\(opacity=0.25\)\) # keep/,
  );
  assert.deepEqual(inspect(edited).board, next);
});

test("Plugin controls preserve Python across successive literal and duration edits", () => {
  const source = `from manim import *
from manim_ml.neural_network import NeuralNetwork, FeedForwardLayer
# 🌍 preserve Unicode offsets
class BasicScene(ThreeDScene):
    def construct(self):
        nn = NeuralNetwork([FeedForwardLayer(3)], layer_spacing=0.25)
        self.add(nn)
        self.play(nn.make_forward_pass_animation())
`;
  const controls = inspect(source).plan.controls!;
  const first = changeControl(
    source,
    controls,
    controls.find((c) => c.name === "Nodes")!,
    "12",
  );
  const second = changeControl(
    first.source,
    first.nextControls,
    first.nextControls.find((c) => c.insertDuration)!,
    "5",
  );
  const third = changeControl(
    second.source,
    second.nextControls,
    second.nextControls.find((c) => c.name === "Run time (s)")!,
    "4.5",
  );
  assert.equal(
    third.source,
    source
      .replace("Layer(3)", "Layer(12)")
      .replace("animation())", "animation(), run_time=4.5)"),
  );
  assert.equal(
    inspect(third.source).plan.controls!.find((c) => c.name === "Run time (s)")!
      .value,
    4.5,
  );
});

test("Design recognizes Slides without running plugin code", () => {
  const scene = inspect(
    "from manim_slides import Slide\nclass Talk(Slide):\n    def construct(self):\n        self.wait(2)\n",
  );
  assert.equal(scene.scene, "Talk");
  assert.equal(scene.plan.controls?.[0].value, 2);
});
import { placePlugin, positions, origin } from "../src/pluginLayout";
test("plugin transforms round trip across Python inspection, unicode and CRLF", () => {
  const source = `from manim import *
from manim_ml.neural_network import NeuralNetwork, FeedForwardLayer
class Diagram(Scene):
    def construct(self):
        # \u{1F320}
        nn = NeuralNetwork([FeedForwardLayer(3), FeedForwardLayer(4)])
        nn.move_to(ORIGIN)
        self.add(nn)
        dot = Circle(radius=0.5)
        self.add(dot)
`.replace(/\r?\n/g, "\r\n");
  const plan = inspect(source).plan;
  const id = "nn.input_layers[0]";
  const pose = { x: 0.25, y: -1, scale: 1.2 };
  const first = placePlugin(source, plan.layout!, plan.controls!, id, pose);
  const again = inspect(first.source).plan;
  assert.deepEqual(
    positions(first.source, again.layout!.objects[0]).values[id],
    pose,
  );
  assert.deepEqual(first.layout, again.layout);
  const second = placePlugin(
    first.source,
    again.layout!,
    again.controls!,
    id,
    pose,
  );
  assert.equal(second.source, first.source);
  assert.equal(
    placePlugin(second.source, second.layout, second.controls, id, origin)
      .source,
    source,
  );
});
test("animated plugin layers retain their keyframes on reinspection and reset cleanly", () => {
  const source = `from manim import *
from manim_ml.neural_network import NeuralNetwork, FeedForwardLayer
class Diagram(Scene):
    def construct(self):
        nn = NeuralNetwork([FeedForwardLayer(3), FeedForwardLayer(4)])
        self.add(nn)
        self.wait(2)
`;
  const p = inspect(source).plan;
  const id = "nn.input_layers[0]";
  const pose = {
    ...origin,
    track: [
      [0, 0, 0, 1, 0, 100, 0],
      [30, 1, 2, 1.25, 0, 100, 0],
    ] as import("../src/pluginTrack").TrackPoint[],
  };
  const a = placePlugin(source, p.layout!, p.controls!, id, pose);
  const b = inspect(a.source).plan;
  assert.deepEqual(positions(a.source, b.layout!.objects[0]).values[id], pose);
  assert.equal(
    placePlugin(a.source, b.layout!, b.controls!, id, origin).source,
    source,
  );
});

import { readOverlay, saveOverlay } from "../src/pluginOverlay";
test("chess overlay survives reinspection, edits and removal", () => {
  const source = `from manim import *
from manim_chessrender import ChessBoard
class Example(Scene):
    def construct(self):
        board = ChessBoard()
        board.initialize_board()
        self.add(board)
        self.wait(2)
`;
  function state(source: string) {
    const p = inspect(source).plan;
    return { source, layout: p.layout!, controls: p.controls! };
  }
  const board = {
    bg: "#000000",
    end: 120,
    layers: [layer("Circle", "#70e4d1")],
  };
  const saved = saveOverlay(state(source), board);
  const reopened = state(saved.source);
  assert.deepEqual(readOverlay(reopened.source, reopened.layout)?.board, board);
  assert.equal(saveOverlay(reopened, board).source, saved.source);
  assert.equal(saveOverlay(reopened, { ...board, layers: [] }).source, source);
  assert.throws(
    () =>
      saveOverlay(
        {
          ...reopened,
          source: saved.source.replace("draw(group, 0)", "draw(group, 1)"),
        },
        board,
      ),
    /edited/,
  );
});
