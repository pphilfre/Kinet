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
    await page.getByTitle("Copy this maths state one second forward").click();
    assert.equal(
      await page.getByLabel("Frame", { exact: true }).inputValue(),
      "72",
    );
    if (kind === "Equation") await field("LaTeX", "x^2+1");
    if (kind === "Vector") {
      await field("Vector X", 2);
      await field("Vector Y", 4);
    }
    if (kind === "Axes") {
      await field("Limit ±X", 10);
      await field("Limit ±Y", 6);
    }
    if (kind === "Graph") {
      await field("f(x)", "x/3");
      await field("Limit ±X", 5);
    }
    if (kind === "Graph") await field("Draw %", 100);
    await field("X", x + 40);
    await page.getByTitle(kind + " at frame 72", { exact: true }).waitFor();
    console.log(kind, "keyed");
  }
  await field("Frame", 42);
  assert.equal(await page.getByLabel("Draw %").inputValue(), "50");
  await page.screenshot({ path: ".test/steps.png" });
  assert.equal(await page.getByLabel("Limit ±X").inputValue(), "5.5");
  await click("Vector");
  assert.equal(await page.getByLabel("Vector X").inputValue(), "3");
  assert.equal(await page.getByLabel("Vector Y").inputValue(), "1");
  const drag = async (name) => {
    const box = await page.getByLabel(name, { exact: true }).boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 15, y - 10, { steps: 4 });
    await page.mouse.up();
  };
  await drag("Vector tip");
  await page.getByTitle("Vector at frame 42", { exact: true }).waitFor();
  assert.ok(+(await page.getByLabel("Vector X").inputValue()) > 3);
  await click("Undo");
  await click("Axes");
  assert.equal(await page.getByLabel("Limit ±X").inputValue(), "7");
  await click("Graph");
  await field("Frame", 72);
  assert.equal(await page.getByLabel("f(x)").inputValue(), "x/3");
  await field("Frame", 12);
  assert.equal(await page.getByLabel("f(x)").inputValue(), "cos(x)");
  await click("Play animation");
  await page.waitForFunction(
    () => Number(document.querySelector(".transport input").value) >= 40,
  );
  await click("Pause");
  assert.equal(await page.locator(".track button").count(), 8);
  await field("f(x)", "bad(x)");
  assert.ok(await page.getByRole("alert").count());
  await page.reload();
  await page.locator(".stage").waitFor();
  await field("Frame", 42);
  assert.equal(await page.locator(".track button").count(), 8);
  await page.screenshot({ path: ".test/reload.png" });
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
  await (await d).saveAs(".test/steps.mp4");
  console.log("Math transitions rendered");
  await click("Animate");
  await field("Frame", 0);
  const drop = async (selector, name, text, at = 0.5) => {
    const dataTransfer = await page.evaluateHandle(
      ({ name, text }) => {
        const d = new DataTransfer();
        d.items.add(new File([text], name, { type: "text/plain" }));
        return d;
      },
      { name, text },
    );
    const box = await selector.boundingBox();
    await selector.dispatchEvent("drop", {
      dataTransfer,
      clientX: box.x + box.width * at,
      clientY: box.y + 5,
    });
    await dataTransfer.dispose();
  };
  await drop(
    page.locator(".stage"),
    "points.csv",
    "x,y1,y2\n-3,2,1\n0,0,2\n3,2,1",
  );
  await page.getByLabel("Data points").waitFor();
  assert.equal(
    await page.getByLabel("Data points").inputValue(),
    "-3,2\n0,0\n3,2",
  );
  await field("Frame", 60);
  assert.equal(
    await page.getByLabel("Data points").inputValue(),
    "-3,1\n0,2\n3,1",
  );
  await field("Frame", 30);
  await drag("Data point 2");
  await page.getByTitle("Graph at frame 30", { exact: true }).waitFor();
  console.log(
    "Data point dragged",
    await page.getByLabel("Data points").inputValue(),
  );
  await field("Frame", 60);
  await drop(page.locator(".stage"), "steps.tex", "x=1\nx+1=2");
  await page.getByLabel("LaTeX").waitFor();
  await field("Frame", 120);
  assert.equal(await page.getByLabel("LaTeX").inputValue(), "x+1=2");
  await drop(page.locator(".track").first(), "key.tex", "z=9", 0.75);
  await page.getByTitle("Equation at frame 180", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("LaTeX").inputValue(), "z=9");
  console.log("CSV, LaTeX and track drops passed");
} finally {
  await browser.close();
}

