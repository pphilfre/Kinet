import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const field = async (name, value) => {
    const f = page.getByLabel(name, { exact: true });
    await f.fill(String(value));
    await f.press("Enter");
  };
  await page.goto("http://localhost:5173");
  await page.locator(".project>button").click();
  await click("New motion project");
  await page.locator(".stage").waitFor();

  await click("Code");
  const canvas = page.locator(".stage>svg"),
    r = await canvas.boundingBox();
  await page
    .locator(".sourcePane [draggable]")
    .first()
    .dragTo(canvas, {
      targetPosition: {
        x: Math.round(r.width * 0.25),
        y: Math.round(r.height * 0.5),
      },
    });
  await page.getByLabel("LaTeX").waitFor();
  assert.ok(
    Math.abs(
      Number(await page.getByLabel("X", { exact: true }).inputValue()) - 320,
    ) < 4,
  );
  const code = page.getByLabel("Manim constructor");
  await code.fill('MathTex(r"\\frac{x^{2}+3}{x}")');
  await click("Apply");
  assert.equal(
    await page.getByLabel("LaTeX").inputValue(),
    "\\frac{x^{2}+3}{x}",
  );
  await click("Parts");
  const atom = (i) =>
    page.locator('.symbolRow:first-child [data-part="' + i + '"]');
  await atom(0).click();
  await atom(1).click({ modifiers: ["Shift"] });
  assert.equal(await page.locator(".pickedSymbol").count(), 2);
  await click("Select numerator");
  assert.equal(await page.locator(".pickedSymbol").count(), 4);
  const before = await atom(1).boundingBox();
  const denominator = await atom(4).boundingBox();
  const base = await atom(0).boundingBox();
  await page.mouse.move(base.x + base.width / 2, base.y + base.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    base.x + base.width / 2 + 25,
    base.y + base.height / 2 - 20,
    { steps: 4 },
  );
  await page.mouse.up();
  assert.ok(Math.abs((await atom(1).boundingBox()).x - before.x - 25) < 3);
  assert.ok(Math.abs((await atom(4).boundingBox()).x - denominator.x) < 1);
  await click("Undo");
  await field("Frame", 60);
  await atom(3).click();
  await page.getByLabel("Replace selection").fill("7");
  await click("Replace");
  assert.equal(
    await page.getByLabel("LaTeX").inputValue(),
    "\\frac{x^{2}+7}{x}",
  );
  await click("Python & render");
  await click("Play scene");
  await page.locator("dialog .accept").click();
  await click("Animate");
  await page.locator(".renderMark").waitFor();
  assert.equal(
    await page.getByLabel("Frame", { exact: true }).inputValue(),
    "60",
  );
  await click("Undo");
  assert.equal(
    await page.getByLabel("LaTeX").inputValue(),
    "\\frac{x^{2}+3}{x}",
  );
  await click("Redo");
  await page
    .locator(".renderMark")
    .waitFor({ state: "detached", timeout: 90000 });
  await click("Python & render");
  await page.locator(".watch video").waitFor();
  assert.equal(await page.locator(".warning").count(), 0);
  await click("New file");
  await page.locator("dialog .accept").click();
  await page
    .locator(".cm-content")
    .getByText("construct", { exact: true })
    .waitFor();
  const line = page
    .locator(".cm-line")
    .filter({ hasText: "self.play" })
    .first();
  await page
    .locator(".toolstrip button")
    .filter({ hasText: "Text" })
    .dragTo(line);
  await page.locator(".cm-line").filter({ hasText: "Hello" }).first().waitFor();
  console.log(
    "Python drop, editing, selection, background render, undo and tabs passed",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

