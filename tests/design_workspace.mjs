import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const server = await preview({ preview: { port: 5217, host: "127.0.0.1" } });
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 800 } });
  p.setDefaultTimeout(4000);
  p.on("pageerror", console.log);
  await p.route("**/api/render/inspect", (r) =>
    r.fulfill({
      contentType: "application/json",
      body: execFileSync(
        "src-tauri/runtime/python.exe",
        ["runner/inspect_scene.py"],
        { input: r.request().postData() },
      ),
    }),
  );
  await p.goto("http://127.0.0.1:5217");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.locator(".tourWindow").waitFor();
  await p.keyboard.press("Escape");

  const rows = await p
    .locator(".filters :is(.switch,.sort)")
    .evaluateAll((items) =>
      items.map((item) => item.getBoundingClientRect().height),
    );
  assert.equal(rows.length, 3);
  assert.equal(new Set(rows).size, 1);
  await p.getByText("Fourier series", { exact: true }).first().click();
  await p.locator(".functionField .katex").waitFor();
  await p.getByTitle("Edit function").click();
  await p.locator(".mathPad").getByText("+", { exact: true }).click();
  await p.locator(".mathPad").getByText("2", { exact: true }).click();
  assert.equal(
    await p.getByLabel("Function", { exact: true }).inputValue(),
    "sin(1*x)/1+2",
  );
  await click("Done");
  await p.locator(".functionField .katex").waitFor();
  await click("Source");
  const key = p
    .locator(".sceneSource .cm-line")
    .filter({ hasText: '"frame":180' })
    .first();
  await key.click({ position: { x: 100, y: 10 } });
  await click("Jump to key");
  await p
    .locator(".stepList button[aria-current]")
    .filter({ hasText: "180f" })
    .waitFor();
  const colors = await p
    .locator(".sceneSource .cm-line span")
    .evaluateAll(
      (items) =>
        new Set(items.map((item) => getComputedStyle(item).color)).size,
    );
  assert.ok(colors > 2);
  await p.getByLabel("Artboard aspect ratio").selectOption("9:16");
  await p
    .locator('svg[aria-label="Artboard"][viewBox="437.5 0 405 720"]')
    .waitFor();
  console.log(
    "Home alignment, maths keypad, source syntax, key jump and portrait passed",
  );
} finally {
  await b.close();
  server.httpServer.closeAllConnections();
  server.httpServer.close();
}
