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
  await p.locator(".cm-selectionBackground").first().waitFor();
  assert.equal(
    await p
      .locator(".cm-content")
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor),
    "rgba(0, 0, 0, 0)",
  );
  await p.keyboard.insertText(
    "from manim import *\nfrom manim_ml.neural_network import NeuralNetwork, FeedForwardLayer\nclass BasicScene(ThreeDScene):\n    def construct(self):\n        nn = NeuralNetwork([FeedForwardLayer(3), FeedForwardLayer(4)], layer_spacing=0.25)\n        self.add(nn)\n        self.play(nn.make_forward_pass_animation())",
  );
  await p.waitForTimeout(500);
  await click("Design");
  await p.locator(".motion .pluginFields").waitFor();
  const hit = p.locator('[data-object="nn.input_layers[1]"] .objectHit');
  const box = await hit.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x, y - 36, { steps: 6 });
  await p.mouse.up();
  assert.ok((await hit.boundingBox()).y < box.y - 10);
  await click("Undo");
  assert.ok(Math.abs((await hit.boundingBox()).y - box.y) < 2);
  await click("Redo");
  await p.getByLabel("Layer spacing").fill("0.45");
  await p.getByLabel("Layer spacing").press("Enter");
  await p.getByLabel("Run time (s)").fill("4.5");
  await p.getByLabel("Run time (s)").press("Enter");
  const jobs = [];
  await p.route("**/api/render", async (r) => {
    jobs.push(r.request().postDataJSON());
    await r.fulfill({ json: { error: "End of render request fixture" } });
  });
  for (const [name, engine] of [
    ["Manim CE", "ce"],
    ["ManimGX Rust", "gx"],
  ]) {
    await p
      .locator(".rendererSwitch button")
      .nth(engine === "gx" ? 0 : 1)
      .click();
    await click("Render");
    await p
      .locator(".renderOverlay pre")
      .filter({ hasText: "End of render request fixture" })
      .waitFor();
    await click("Close render");
    assert.equal(jobs.at(-1).engine, engine);
    assert.equal(jobs.at(-1).scene, "BasicScene");
    const scene = jobs
      .at(-1)
      .work.files.find((f) => f.path === jobs.at(-1).path);
    assert.ok(scene.source.includes("layer_spacing=0.45"));
    assert.ok(scene.source.includes("run_time=4.5"));
    assert.equal(
      scene.source.match(/nn\.input_layers\[1\]\.shift/g)?.length,
      1,
    );
    assert.ok(scene.source.includes("nn.connective_layers[0].edges.become"));
  }
  await click("Code");
  await p.locator(".cm-content").waitFor();
  await p
    .locator(".output pre")
    .evaluate((e) => (e.textContent = "test".repeat(450)));
  for (const width of [1024, 1280, 1440]) {
    await p.setViewportSize({ width, height: 760 });
    await p.waitForTimeout(120);
    const bounds = await p
      .locator(".output pre")
      .evaluate((e) => [
        e.getBoundingClientRect().bottom,
        e.scrollWidth - e.clientWidth,
      ]);
    assert.ok(Math.abs(bounds[0] - 760) <= 3, JSON.stringify(bounds));
    assert.equal(bounds[1], 0);
  }
  console.log(
    "Design edits, both renderer payloads and Code log layout passed",
  );
} finally {
  await b.close();
  server.httpServer.closeAllConnections();
  server.httpServer.close();
}
