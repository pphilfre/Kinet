// Run after npm run build with the prepared Windows fixtures used by plugin_render.py.
// node tests/plugin_capture.mjs .test manim-chessrender
// node tests/plugin_capture.mjs .test manim-ml
import { resolve, join } from "node:path";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
const [root, plugin] = process.argv.slice(2);
if (!root || !["manim-chessrender", "manim-ml"].includes(plugin))
  throw Error("Supply the fixture directory and plugin name");
const chess = plugin === "manim-chessrender";
const code = chess
  ? `from manim import *
from manim_chessrender import ChessBoard
class Example(Scene):
    def construct(self):
        board = ChessBoard()
        board.initialize_board()
        self.add(board)
        self.wait(2)`
  : `from manim import *
from manim_ml.neural_network import NeuralNetwork, FeedForwardLayer
class Example(Scene):
    def construct(self):
        nn = NeuralNetwork([FeedForwardLayer(3), FeedForwardLayer(5), FeedForwardLayer(2)])
        self.add(nn)
        self.wait(1)`;
import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const server = await preview({ preview: { port: 5217, host: "127.0.0.1" } });
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 800 } });
  p.setDefaultTimeout(4000);
  p.on("pageerror", console.log);
  await p.route("**/api/render/inspect", (r) =>
    r.fulfill({
      contentType: "application/json",
      body: execFileSync(
        "src-tauri/runtime/python.exe",
        ["runner/inspect_scene.py"],
        { input: r.request().postData() },
      ),
    }),
  );
  await p.goto("http://127.0.0.1:5217");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.locator(".tourWindow").waitFor();
  await p.keyboard.press("Escape");
  await p
    .getByTitle("Open The trapezoidal rule", { exact: true })
    .first()
    .click();
  await p.locator(".cm-content").click();
  await p.keyboard.press("Control+a");

  await p.keyboard.insertText(code);
  await p.waitForTimeout(500);

  const files = new Map();
  await p.route("**/api/render/*/video", (r) =>
    r.fulfill({
      body: files.get(r.request().url().split("/").at(-2)),
      contentType: "video/mp4",
    }),
  );
  await p.route("**/api/render/*", (r) =>
    r.fulfill({ json: { state: "ready", log: "ok" } }),
  );
  await p.route("**/api/render", async (r) => {
    const j = r.request().postDataJSON();
    const folder = mkdtempSync(join(tmpdir(), "kinet-capture-"));
    const scene = j.work.files.find((f) => f.path === j.path);
    assert.ok(scene.source.includes("class Example("));
    execFileSync(
      resolve("src-tauri/gx/python.exe"),
      ["-B", resolve("runner/render.py")],
      {
        cwd: folder,
        timeout: 30000,
        input: JSON.stringify(j),
        env: {
          ...process.env,
          KINET_PLUGIN_DIR: resolve(root, "plugins-gx", plugin),
        },
      },
    );
    files.set(j.requestId, readFileSync(join(folder, "video.mp4")));
    await r.fulfill({ json: { key: j.requestId } });
  });
  p.setDefaultTimeout(20000);
  await click("Design");
  await p.locator("[data-object] image").first().waitFor();
  if (!chess) {
    const first = '[data-object="nn.input_layers[0]"]';
    await p.locator(first + " .objectHit").click();
    const old = await p.locator(first + " image").getAttribute("href");
    await p.locator(".pluginFields input").first().fill("6");
    await p.waitForFunction(
      ({ first, old }) => {
        const next = document
          .querySelector(first + " image")
          ?.getAttribute("href");
        return next && next !== old;
      },
      { first, old },
    );
  }
  const hit = chess
    ? p.locator(".objectHit").first()
    : p.locator('[data-object="nn.input_layers[1]"] .objectHit');
  const frame = p.locator(".timeReadout input").last();
  await frame.fill("30");
  await frame.press("Enter");
  const box = await hit.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y - 36, { steps: 6 });
  await p.mouse.up();
  assert.ok((await hit.boundingBox()).y < box.y - 10);
  const frames = await p
    .locator("[data-object] image")
    .evaluateAll((images) => images.map((img) => img.getAttribute("href")));
  assert.equal(new Set(frames).size, chess ? 1 : 3);
  for (const src of frames) {
    assert.ok(
      await p.evaluate(async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(image, 0, 0);
        return ctx
          .getImageData(0, 0, image.width, image.height)
          .data.some((n, i) => i % 4 !== 3 && n > 120);
      }, src),
      "Missing object pixels",
    );
  }
  if (chess) {
    await click("Add Circle");
    assert.ok(
      await p.locator(".artboardTitle").evaluate((el) => {
        const label = document.createRange();
        label.selectNodeContents(el.firstChild);
        const title = label.getBoundingClientRect(),
          select = el.querySelector("select").getBoundingClientRect();
        return (
          Math.abs(
            (title.top + title.bottom - select.top - select.bottom) / 2,
          ) < 2 &&
          select.left >= title.right &&
          select.right <= el.getBoundingClientRect().right + 1
        );
      }),
    );
    await click("Motion paths");
    assert.equal(
      await p
        .getByRole("button", { name: "Motion paths", exact: true })
        .getAttribute("aria-pressed"),
      "false",
    );
    await click("Motion paths");
  }
  await click("Render");
  await p.locator(".timeline .tracks").waitFor();
  await p.waitForFunction(
    () => document.querySelector(".canvasMovie")?.duration > 0,
  );
  const seconds = await p.locator(".canvasMovie").evaluate((v) => v.duration);
  assert.ok(seconds >= (chess ? 2 : 1));
  console.log(plugin, "capture, drag and timeline passed");
} finally {
  await b.close();
  server.httpServer.closeAllConnections();
  server.httpServer.close();
}
