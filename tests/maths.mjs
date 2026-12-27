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
  for (const [kind, x, y, width, props] of [
    ["Equation", 320, 180, 320, { LaTeX: "\\frac{a}{b}+x^2" }],
    ["Vector", 960, 180, 400, { "Vector X": 4, "Vector Y": -2 }],
    ["Axes", 320, 520, 480, { "Limit ±X": 4, "Limit ±Y": 2 }],
    [
      "Graph",
      960,
      520,
      480,
      { "f(x)": "cos(x)", "Limit ±X": 6, "Limit ±Y": 2 },
    ],
  ]) {
    await field("Frame", 12);
    await click("Insert");
    await click(kind);
    for (const [label, value] of Object.entries({
      ...props,
      X: x,
      Y: y,
      Width: width,
    }))
      await field(label, value);
    if (kind === "Graph") await field("Draw %", 0);
    await field("Frame", 72);
    if (kind === "Graph") await field("Draw %", 100);
    await field("X", x + 40);
    await page.getByTitle(kind + " at frame 72", { exact: true }).waitFor();
    console.log(kind, "keyed");
  }
  await field("Frame", 42);
  assert.equal(await page.getByLabel("Draw %").inputValue(), "50");
  await page.screenshot({ path: ".test/math.png" });
  assert.equal(await page.locator(".track button").count(), 8);
  await field("f(x)", "bad(x)");
  assert.ok(await page.getByRole("alert").count());
  await page.reload();
  await page.locator(".stage").waitFor();
  await field("Frame", 42);
  assert.equal(await page.locator(".track button").count(), 8);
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
  await (await d).saveAs(".test/maths.mp4");
  console.log("Rendered");
} finally {
  await browser.close();
}
