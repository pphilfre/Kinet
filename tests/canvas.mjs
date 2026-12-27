import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({
  viewport: { width: 1380, height: 850 },
  deviceScaleFactor: 0.7,
});
const shot = async (n) => {
  await p.waitForTimeout(350);
  if (process.env.KINET_SHOTS)
    await p.screenshot({ path: ".test/" + n + ".png" });
};
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.log(e.message);
});
p.on("console", (msg) => {
  if (msg.type() === "error") console.log(msg.text().slice(0, 175));
});
p.setDefaultTimeout(6500);
try {
  await p.goto(process.env.KINET_URL || "http://127.0.0.1:5173");
  await p.locator("button[title=Settings]").click();
  await shot("preferences");
  await p.locator(".themes .light").click();
  await p.locator(".prefGrid aside").getByText("Python").click();
  await shot("prefLight");
  await p.locator('[title="Close settings"]').click();
  await shot("lightHome");
  await p.locator('[title="Project type"]').click();
  await p.getByRole("menuitem", { name: "Python project" }).click();
  await p.locator("dialog.prompt input").fill("Testing");
  await p.locator("dialog.prompt .accept").click();
  await p.locator(".cm-content").click();
  await p.keyboard.press("Control+a");
  await p.keyboard.insertText(`from manim import *
class Main(Scene):
    def construct(self):
        title=Text("Kinet").shift(UP*2)
        eq=MathTex("x^2").shift(DOWN)
        self.play(Write(title),Write(eq),run_time=1)
        self.wait(.5)`);
  await p.locator("nav").getByText("Studio").click();
  await p.waitForSelector(".stage");
  assert.equal(await p.locator(".layerRow").count(), 2);
  const play = p.locator('[title="Play animation"]').first();
  await play.click();
  await p.locator("header .blue").filter({ hasText: "Run Python" }).waitFor();
  await play.click();
  const ready = async () =>
    p.waitForFunction(
      () => document.querySelector(".canvasMovie")?.readyState >= 2,
      null,
      { timeout: 90000 },
    );
  await ready();
  await p.waitForFunction(
    () => document.querySelector(".canvasMovie").currentTime > 0.1,
  );
  let r = await p.locator(".ruler").first().boundingBox();
  await p.mouse.click(r.x + r.width / 2, r.y + 8);
  await shot("scrub");
  const movie = p.locator(".canvasMovie");
  const src = await movie.getAttribute("src");
  assert.ok(
    await movie.evaluate(
      (v) => v.paused && Math.abs(v.currentTime - 0.75) < 0.025,
    ),
  );
  assert.match(await p.locator(".transport output").innerText(), /0.75/);
  await p.locator("[data-track] > button").first().click({ button: "right" });
  await p.getByText("Delete layer", { exact: true }).last().click();
  assert.equal(await p.locator(".layerRow").count(), 1);
  await ready();
  assert.notEqual(await movie.getAttribute("src"), src);
  await shot("deleted");
  await p.locator("[data-track] > button").first().click();
  await p.locator('.timeline [title="Delete layer"]').click();
  assert.equal(await p.locator(".layerRow").count(), 0);
  assert.deepEqual(errors, []);
  console.log("ok");
} finally {
  await browser.close();
}
