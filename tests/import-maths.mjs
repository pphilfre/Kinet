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
  for (const [file, y] of [
    ["curves.csv", 485],
    ["algebra.tex", 165],
  ]) {
    await page.getByLabel("Import maths").setInputFiles("examples/" + file);
    await page
      .getByLabel(file.endsWith("csv") ? "Data points" : "LaTeX")
      .waitFor();
    await click("Design");
    await field("Y", y);
  }
  await page.reload();
  await page.locator(".stage").waitFor();
  assert.equal(await page.locator(".track button").count(), 7);
  await field("Frame", 60);
  await page.screenshot({ path: ".test/imported.png" });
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
  await (await d).saveAs(".test/imported.mp4");
  console.log("Imported examples rendered");
} finally {
  await browser.close();
}
