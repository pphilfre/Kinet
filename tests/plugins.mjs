import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";

// Run after npm run build. All inventory and README requests stay in this fixture.
const server = await preview({
  preview: { port: 5212, host: "127.0.0.1", strictPort: true },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 860 },
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/render/inventory", (r) =>
    r.fulfill({
      json: {
        python: "3.13",
        packages: {
          "manim-voiceover": {
            name: "manim-voiceover",
            version: "0.4.0",
            managed: true,
          },
        },
      },
    }),
  );
  const text = [
    "# Example",
    "",
    '<img src="https://example.test/large" width="99999" height="99999" onerror="alert(1)">',
    '<script>window.fail=true</script><iframe src="https://example.test/bad"></iframe>',
    "",
    "![Fallback](https://example.test/missing)",
    "",
    "|Name|Value|",
    "|---|---|",
    "|Long|" + "x".repeat(600) + "|",
    "",
    "~~~python",
    "print(" + "x".repeat(1000) + ")",
    "~~~",
  ].join("\n");
  await page.route("https://pypi.org/**", (r) =>
    r.fulfill({
      json: {
        info: { description: text, description_content_type: "text/markdown" },
      },
    }),
  );
  await page.route("https://example.test/**", (r) =>
    r.request().url().endsWith("large")
      ? r.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="5000" height="2000"><rect width="5000" height="2000" fill="green"/></svg>',
        })
      : r.abort(),
  );
  await page.goto("http://127.0.0.1:5212");
  await page.locator(".tourWindow").waitFor();
  await page.keyboard.press("Escape");
  await page
    .getByTitle("Open The trapezoidal rule", { exact: true })
    .first()
    .click();
  await page.getByTitle("Plugins", { exact: true }).click();
  const dialog = page.locator(".pluginWindow");
  await dialog.locator(".readme h1").waitFor();
  assert.ok(
    await dialog.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
  );
  const dimensions = await dialog.boundingBox();
  await dialog.getByRole("button", { name: /Installed · 1/ }).click();
  assert.deepEqual(await dialog.boundingBox(), dimensions);
  await dialog.locator(".missingImage").waitFor();
  assert.equal(
    await dialog
      .locator(".readme script,.readme iframe,.readme [onerror]")
      .count(),
    0,
  );
  assert.equal(await dialog.locator(".pluginList button").count(), 1);
  assert.equal(await dialog.locator(".removePlugin").innerText(), "Remove");
  assert.equal(await dialog.locator(".togglePlugin").innerText(), "Disable");
  for (const width of [1366, 1024, 800, 640]) {
    await page.setViewportSize({ width, height: 720 });
    await page.waitForTimeout(100);
    const sizes = await dialog
      .locator(".readme,.pluginList,.pluginDetail,.pluginSplit")
      .evaluateAll((nodes) =>
        nodes.map((el) => [el.className, el.scrollWidth - el.clientWidth]),
      );
    assert.deepEqual(
      sizes.filter(([, w]) => w > 1),
      [],
      JSON.stringify({ width, sizes }),
    );
    assert.ok(
      await dialog
        .locator(".readme img")
        .first()
        .evaluate(
          (img) => img.naturalWidth === 5000 && img.clientHeight <= 340,
        ),
    );
  }
  assert.deepEqual(errors, []);
  console.log("Plugin dialog, README sanitization and media layout passed.");
} finally {
  await browser.close();
  server.httpServer.closeAllConnections();
  server.httpServer.close();
}
