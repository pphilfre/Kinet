// Run after npm run dev. This uses isolated browser storage and no cloud account.
import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(10000);
  await p.goto("http://localhost:5173");
  await p.locator(".project>button").click();
  await p.getByText("The trapezoidal rule", {exact:true}).click();
  const title = async (name) =>
    p.getByTitle(name, { exact: true }).first().click();
  await title("Toggle worktree");
  assert.equal(await p.locator(".left").count(), 0);
  await title("Toggle worktree");
  await p.locator(".project>button").click();
  await p.getByText("New local project").click();
  await p.locator("dialog input").fill("Studio test");
  await p.locator("dialog .accept").click();
  await p
    .locator(".project>button")
    .filter({ hasText: "Studio test" })
    .waitFor();
  await p.locator(".cm-content").click();
  await p.keyboard.press("Control+End");
  await p.keyboard.insertText("\n# local persistence");
  await p.reload();
  await p.getByText("# local persistence").waitFor();
  await title("New file");
  await p.locator("dialog input").fill("scenes/extra.py");
  await p.locator("dialog .accept").click();
  await title("scenes/extra.py");
  const d = p.waitForEvent("download");
  await title("Download Python project");
  const zip = unzipSync(readFileSync(await (await d).path()));
  assert.ok(strFromU8(zip["main.py"]).includes("# local persistence"));
  assert.ok(zip["scenes/extra.py"]);
  await title("main.py");
  await p.getByText("480p", { exact: true }).click();
  await p.getByRole("button", { name: "Save clip" }).click();
  await p.locator("dialog .accept").click();
  await p.waitForFunction(
    () =>
      document.querySelector(".output")?.innerText.includes("Main · 480p") ||
      document.querySelector(".warning"),
    {},
    { timeout: 90000 },
  );
  if (await p.locator(".warning").count())
    throw Error((await p.locator("pre").innerText()).slice(-500));
  const download = p.waitForEvent("download");
  await title("Download MP4");
  const mp4 = readFileSync(await (await download).path());
  assert.equal(mp4.subarray(4, 8).toString(), "ftyp");
  await title("Add to sequence");
  await p.locator(".live").click();
  await p.locator("dialog .accept").click();
  await p.locator(".toolstrip button").last().click();
  await p.waitForFunction(
    () =>
      document.querySelector(".watch video")?.duration >= 2.9 ||
      document.querySelector(".warning"),
    {},
    { timeout: 30000 },
  );
  if (await p.locator(".warning").count())
    throw Error(await p.locator("pre").innerText());
  await p.locator(".live").click();
  await p.locator(".drop").click();
  const shots = p.locator(".shot");
  await shots.nth(1).dragTo(shots.first());
  const combined = p.waitForEvent("download", { timeout: 30000 });
  await p.getByText("Export sequence").click();
  await (await combined).saveAs(".test/combined.mp4");
  console.log("Live preview, drag and combined render passed");
  const archive = await (await d).path();
  await p
    .locator("#archive")
    .setInputFiles({
      name: "Recovery.zip",
      mimeType: "application/zip",
      buffer: readFileSync(archive),
    });
  await p
    .locator(".project>button")
    .filter({ hasText: "Recovery (restored)" })
    .waitFor();
  await p.getByText("# local persistence").waitFor();
  await title("scenes/extra.py");
  console.log("Source archive round trip passed");
  assert.deepEqual(errors, []);
  console.log(
    "Worktree, blank project, persisted Python edit, nested module, ZIP and MP4 passed.",
  );
} finally {
  await browser.close();
}
