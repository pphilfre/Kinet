import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(4500);
  page.on("pageerror", console.error);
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

  await click("Insert");
  await click("Equation");
  await field("LaTeX", "\\frac{2^{3}}{2}=4");
  await click("Parts");
  const symbol = (i) =>
    page.locator('.symbolRow:first-child [data-part="' + i + '"]');
  await symbol(1).waitFor();
  await click("Code");
  await field("Frame", 60);
  await page.screenshot({ path: ".test/parts-initial.png" });
  const drag = async (i, dx, dy) => {
    const r = await symbol(i).boundingBox();
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 7 });
    await page.mouse.up();
  };
  const begin = await symbol(1).boundingBox();
  const other = await symbol(0).boundingBox();
  await drag(1, 60, -32);
  await page.screenshot({ path: ".test/parts-drag.png" });
  console.log(await page.locator(".symbolHeader").textContent());
  assert.match(await page.locator(".symbolHeader").textContent(), /Exponent/);
  assert.ok(Math.abs((await symbol(1).boundingBox()).x - begin.x - 60) < 3);
  assert.ok(Math.abs((await symbol(0).boundingBox()).x - other.x) < 2);
  await field("Symbol scale", 135);
  await symbol(2).click();
  assert.match(
    await page.locator(".symbolHeader").textContent(),
    /Denominator/,
  );
  await drag(2, -45, 12);
  await field("Symbol opacity", 50);
  await page.screenshot({ path: ".test/parts.png" });
  await click("Simplify · 1s");
  assert.equal(await page.getByLabel("LaTeX").inputValue(), "\\frac{8}{2}=4");
  await click("Simplify · 1s");
  assert.equal(await page.getByLabel("LaTeX").inputValue(), "4=4");
  await field("Frame", 30);
  assert.ok(Math.abs((await symbol(1).boundingBox()).x - begin.x - 30) < 3);
  await page.reload();
  await symbol(1).waitFor();
  await field("Frame", 60);
  await page.screenshot({ path: ".test/parts-reload.png" });
  await click("Python & render");
  await click("Play scene");
  await page.locator("dialog .accept").click();
  await page.waitForFunction(
    () =>
      document.querySelector(".watch video")?.duration > 1 ||
      document.querySelector(".warning"),
    null,
    { timeout: 100000 },
  );
  if (await page.locator(".warning").count())
    throw Error(await page.locator("pre").innerText());
  const d = page.waitForEvent("download");
  await page.getByTitle("Download MP4").click();
  await (await d).saveAs(".test/parts.mp4");

  console.log(
    "Equation part drag, nested scripts, fraction, reload and MP4 passed",
  );
} finally {
  await browser.close();
}
