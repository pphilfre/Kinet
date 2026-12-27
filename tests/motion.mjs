import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  p.setDefaultTimeout(6000);
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const field = async (name, value) => {
    const el = p.getByLabel(name, { exact: true });
    await el.fill(value);
    await el.press("Enter");
  };
  await p.goto("http://localhost:5173");

  await p.locator(".stage").waitFor();
  await p.screenshot({ path: ".test/motion.png" });
  const nav = () => p.locator("header nav button").evaluateAll(bs => bs.map(b=>b.getBoundingClientRect().x));
  const positions = await nav();
  await click("Play animation");
  const samples = await p.evaluate(async () => {
    const frames = new Set();
    const start = performance.now();
    const layer = document.querySelector(".stage g[data-layer]:last-of-type");
    while(performance.now()-start<1000){
      await new Promise(requestAnimationFrame);
      frames.add(layer.getAttribute("transform"));
    }
    return frames.size;
  });
  console.log("Distinct positions in one second",samples);
  await click("Pause");
  await field("Frame","80");
  await click("Python & render");
  await p.locator(".cm-content").waitFor();
  assert.deepEqual(await nav(),positions);
  await click("Animate");
  assert.equal(await p.getByLabel("Frame",{exact:true}).inputValue(),"80");
  await field("Frame", "13");
  await field("X", "900");
  assert.equal(await p.locator(".track button").count(), 56);
  await p.getByTitle("Undo", { exact: true }).click();
  assert.equal(await p.locator(".track button").count(), 55);
  await p.getByTitle("Redo", { exact: true }).click();
  const drag = async (locator, dx, dy) => {
    const box = await locator.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await p.mouse.down();
    await p.mouse.move(
      box.x + box.width / 2 + dx,
      box.y + box.height / 2 + dy,
      { steps: 6 },
    );
    await p.mouse.up();
  };
  await drag(p.locator('.stage g[fill="#6ce2db"] circle'), -60, 15);
  assert.ok(
    Number(await p.getByLabel("X", { exact: true }).inputValue()) < 850,
  );
  await drag(p.getByTitle("Mint at frame 13", { exact: true }), 30, 0);
  assert.equal(
    await p.getByTitle("Mint at frame 13", { exact: true }).count(),
    0,
  );
  const key = (title) => p.getByTitle(title, {exact:true});
  const selected = p.locator('.track button[aria-pressed=true]');
  await key("Mint at frame 40").click();
  await key("Amber at frame 60").click({modifiers:["Shift"]});
  assert.equal(await selected.count(),6);
  await drag(key("Mint at frame 40"), 16, 0);
  assert.equal(await selected.count(),6);
  assert.equal(await key("Mint at frame 40").count(),0);
  await field("Frame","120");
  await key("More shapes").click();
  await key("Add Star").click();
  await key("Star at frame 120").waitFor();
  const star = p.locator(".stage g[data-layer]").last();
  await field("Frame","119");
  assert.equal(await star.getAttribute("opacity"),"0");
  await field("Frame","120");
  assert.equal(await star.getAttribute("opacity"),"1");
  await field("Frame","180");
  await click("Add Text");
  await field("Text", "Manim");
  await p.reload();
  await p.getByText("Manim", { exact: true }).first().waitFor();
  await click("Python & render");
  await click("Play scene");
  await p.locator("dialog .accept").click();
  await p.waitForFunction(
    () =>
      document.querySelector(".watch video")?.duration >= 3.9 ||
      document.querySelector(".warning"),
    null,
    { timeout: 45000 },
  );
  if (await p.locator(".warning").count())
    throw Error(await p.locator("pre").innerText());
  const video = p.waitForEvent("download");
  await key("Download MP4").click();
  await (await video).saveAs(".test/timed.mp4");
  const download = p.waitForEvent("download");
  await p.getByTitle("Download Python project").click();
  const archive = await download;
  await p.locator(".cm-content").click();
  await p.keyboard.press("Control+End");
  await p.keyboard.insertText("\n# preserve manual edits");
  await click("Try Motion");
  await p.locator(".project>button").click();
  await p
    .locator(".menu button")
    .filter({ hasText: "Orbit study" })
    .first()
    .click();
  await p.locator(".cm-content").click();
  await p.keyboard.press("Control+End");
  await p.getByText("# preserve manual edits").waitFor();
  await p.locator("#archive").setInputFiles({
    name: "Orbit.zip",
    mimeType: "application/zip",
    buffer: (await import("node:fs")).readFileSync(await archive.path()),
  });
  await p.locator(".stage text").filter({ hasText: "Manim" }).first().waitFor();
  assert.equal(await p.locator(".track button").count(), 58);
  assert.deepEqual(errors, []);
  console.log("Motion editing, history, reload and Manim render passed");
} finally {
  await b.close();
}


