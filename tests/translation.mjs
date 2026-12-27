import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1480, height: 910 },
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const field = (name) => page.getByLabel(name, { exact: true }).first();
  const edit = async (name, value) => {
    await field(name).fill(String(value));
    await field(name).press("Enter");
  };
  const synced = async () =>
    page
      .locator(".sourcePane .codeTitle strong")
      .filter({ hasText: "Synced" })
      .waitFor();
  await page.goto(process.env.KINET_URL || "http://127.0.0.1:5173");
  await page.locator('[title="Project type"]').click();
  await page.getByRole("menuitem", { name: "Python project" }).click();
  await page.locator("dialog.prompt input").fill("Bidirectional");
  await page.locator("dialog.prompt .accept").click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  const other =
    "class Other(m.Scene):\n    def construct(self):\n        self.add(m.Square())";
  await page.keyboard.insertText(`import manimgx as m
# 🟡 keep this
class Demo(m.Scene):
    def construct(self):
        ball=m.Circle(color=m.BLUE).shift(m.LEFT)
        self.add(ball)
        self.play(ball.animate.shift(m.RIGHT), run_time=2)

${other}`);
  await click("Studio");
  await page.locator(".stage").waitFor();
  await click("Source");
  const source = field("Scene Python");
  await synced();
  assert.equal(await field("X").inputValue(), "550");
  await click("Object");
  await edit("X", 730);
  const changed = await source.inputValue();
  assert.match(changed, /move_to\(\[1, 0, 0\]\)/);
  assert.ok(changed.endsWith(other));
  await source.fill(changed + "\n(");
  await page
    .locator(".codeTitle strong")
    .filter({ hasText: "Error" })
    .waitFor();
  assert.equal(await field("X").inputValue(), "730");
  await source.fill(changed.replace("[1, 0, 0]", "[2, 0, 0]"));
  await synced();
  assert.equal(await field("X").inputValue(), "820");
  await click("Add Box");
  const timeline = await source.inputValue();
  assert.ok(timeline.includes("DATA = ") && timeline.endsWith(other));
  await source.fill(timeline.replace('"x":820', '"x":895'));
  await synced();
  await page.locator(".layerRow").filter({ hasText: "ball" }).first().click();
  assert.equal(await field("X").inputValue(), "895");
  assert.equal(await page.locator(".scenes>button").count(), 1);
  await click("Code");
  await field("Scene").selectOption({ label: "Other · main.py" });
  await click("Studio");
  await page.locator(".stage").waitFor();
  assert.equal(await page.locator(".layerRow").count(), 1);
  await click("Code");
  await field("Scene").selectOption({ label: "Demo · main.py" });
  await click("Studio");
  await page.locator(".stage").waitFor();
  assert.equal(await page.locator(".layerRow").count(), 2);
  await page.locator("header .logo").click();
  await click("New project");
  await page.locator("dialog.prompt input").fill("Visual first");
  await page.locator("dialog.prompt .accept").click();
  await click("Add Circle");
  await edit("X", 401);
  await page
    .locator(".tools")
    .getByRole("button", { name: "Source", exact: true })
    .click();
  const generated = await source.inputValue();
  assert.ok(generated.includes('"x":401'));
  await click("Code");
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(
    generated.replace('"x":401', '"x":734') + "\n# User comment",
  );
  await click("Studio");
  await page.locator(".stage").waitFor();
  assert.equal(await field("X").inputValue(), "734");
  await edit("X", 801);
  await page
    .locator(".tools")
    .getByRole("button", { name: "Source", exact: true })
    .click();
  assert.ok((await source.inputValue()).endsWith("# User comment"));
  assert.ok((await source.inputValue()).includes('"x":801'));
  await page.reload();
  await page.locator(".feature").waitFor();
  await page.getByTitle("Open Visual first", { exact: true }).first().click();
  await click("Studio");
  await page.locator(".stage").waitFor();
  assert.equal(await field("X").inputValue(), "801");
  assert.deepEqual(errors, []);
  console.log(
    "Python ↔ canvas, syntax recovery, structural edits and scene selection passed",
  );
} finally {
  await browser.close();
}
