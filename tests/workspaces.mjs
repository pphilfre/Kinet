import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const page = await b.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(6000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  const el = (s) => page.locator(s).first();
  await page.goto("http://localhost:5173");
  await el(".stage").waitFor();
  for (const width of [1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: width === 1024 ? 680 : 900 });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          "body, header, .tools, .transport, .keyTools, .timeline",
        ),
      ]
        .filter((x) => x.scrollWidth > x.clientWidth + 2)
        .map((x) => [x.className, x.scrollWidth, x.clientWidth]),
    );
    assert.deepEqual(overflow, [], `Layout at ${width}px`);
    if (width === 1024) await page.screenshot({ path: ".test/small.png" });
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await el(".project>button").click();
  await click("New motion project");
  await click("Design");
  assert.equal(await el(".timeline").isVisible(), false);
  await page.getByText("Assets", { exact: true }).first().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: ".test/design.png" });
  await el(".components [draggable]").dragTo(el(".stage>svg"));
  await el(".layerRow,.stage [data-layer]").waitFor();
  await click("Animate");
  const ruler = el(".ruler"),
    before = await ruler.boundingBox();
  await ruler.click({ position: { x: Math.round(before.width * 0.3), y: 9 } });
  assert.ok(
    Number(await page.getByLabel("Frame", { exact: true }).inputValue()) > 0,
  );
  const x = page.getByLabel("X", { exact: true });
  await x.fill("910");
  await x.press("Enter");
  assert.ok((await page.locator(".track button").count()) >= 2);
  await click("Zoom in");
  assert.ok((await ruler.boundingBox()).width > before.width);
  const scroll = () => el(".keyWindow").evaluate((node) => node.scrollLeft);
  const left = await scroll();
  await page.mouse.move(800, before.y + 10);
  await page.mouse.down();
  await page.mouse.move(1365, before.y + 10, { steps: 6 });
  await page.waitForFunction(
    (start) => document.querySelector(".keyWindow").scrollLeft > start + 40,
    left,
    { timeout: 2500 },
  );
  await page.mouse.up();
  const grip = await el(".timeGrip").boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + grip.width / 2, grip.y - 68, { steps: 6 });
  await page.mouse.up();
  assert.ok((await el(".timeGrip").boundingBox()).y < grip.y - 30);
  await click("Run Manim");
  await el("dialog .accept").click();
  await el(".renderOverlay").waitFor({ timeout: 180000 });
  if (await el(".renderOverlay pre").count())
    throw Error(await el(".renderOverlay pre").innerText());
  await page.waitForFunction(
    () => document.querySelector(".renderOverlay video")?.videoWidth === 1920,
  );
  const download = page.waitForEvent("download");
  await el(".renderOverlay a").click();
  await (await download).saveAs(".test/studio-render.mp4");
  await click("Close render");
  assert.deepEqual(errors, []);
  console.log(
    "Design drop, Animate, scrub, zoom, resize and 1080p Manim download passed",
  );
} finally {
  await b.close();
}
