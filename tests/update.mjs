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
        circle=Circle(color=BLUE)
        square=Square(color=RED).shift(RIGHT*3)
        self.play(Write(title),run_time=2)
        self.play(Create(circle),Create(square))
        self.play(circle.animate.shift(LEFT*2))
        self.wait(1)`);
  await shot("codeLight");
  await p.locator("nav").getByText("Studio").click();
  await p.waitForSelector(".stage");
  await shot("studioLight");
  assert.equal(await p.locator(".layerRow").count(), 3);
  await p.locator(".layerRow").getByText("circle").click();
  await p
    .locator(".layerRow")
    .getByText("square")
    .click({ modifiers: ["Shift"] });
  await p.locator('[title^="Group selection"]').click();
  await p.waitForSelector(".groupRow");
  await p.locator('button[title="Show generated Python"]').click();
  await shot("sourceLight");
  await p.locator('button[title="Close code"]').click();
  await p.locator(".groupRow").getByText("Group 1").click();
  await p
    .locator(".layerRow")
    .getByText("Kinet")
    .click({ modifiers: ["Shift"] });
  await p.keyboard.press("Control+g");
  assert.equal(await p.locator(".groupRow").count(), 2);
  await p.locator(".groupRow").getByText("Group 2").click();
  const position = async () =>
    p
      .locator(".stage g[data-layer]")
      .evaluateAll((items) => items.map((el) => el.getAttribute("transform")));
  const before = await position();
  const bounds = await p.locator(".stage g[data-layer]").first().boundingBox();
  await p.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await p.mouse.down();
  await p.mouse.move(
    bounds.x + bounds.width / 2 + 32,
    bounds.y + bounds.height / 2 + 20,
    { steps: 8 },
  );
  await p.mouse.up();
  const after = await position();
  assert.ok(after.every((item, i) => before[i] !== item));
  await p.keyboard.press("Control+Shift+g");
  assert.equal(await p.locator(".groupRow").count(), 1);
  await p.locator(".stage").hover();
  await p.mouse.wheel(0, -180);
  await shot("zoom21");
  assert.notEqual(await p.locator('[title="Fit canvas"]').innerText(), "100%");
  const offsets = await p
    .locator(".track button[data-frame]")
    .evaluateAll((items) =>
      items.map((el) => {
        const a = el.getBoundingClientRect(),
          b = el.parentElement.getBoundingClientRect();
        return Math.abs(a.top + a.height / 2 - b.top - b.height / 2);
      }),
    );
  assert.ok(offsets.every((v) => v < 1));
  await p.locator("header .blue").click();
  await p.waitForTimeout(150);
  assert.match(await p.locator("header .blue").innerText(), /Python/);
  await p.locator("button[title=Settings]").click();
  await p.locator(".prefGrid aside").getByText("Appearance").click();
  await p.locator(".themes .dark").click();
  await p.keyboard.press("Escape");
  await shot("studio21");
  assert.deepEqual(errors, []);
  console.log("ok");
} finally {
  await browser.close();
}
