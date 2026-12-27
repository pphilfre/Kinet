import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 760 },
  });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  await page.goto(process.env.KINET_URL || "http://127.0.0.1:5173");
  await page.locator(".feature").waitFor();
  assert.equal(await page.locator(".card").count(), 6);
  await button("New project").click();
  await page.locator("dialog.prompt input").fill("Studio test");
  await button("Create project").click();
  await button("Add Circle").click();
  await page.locator(".stage g[data-layer]").waitFor();
  await button("Add visual scene").click();
  await button("Add scene").click();
  await button("Add Box").click();
  assert.equal(await page.locator(".scenes>button").count(), 2);
  await button("Code").click();
  await page.locator(".cm-content").waitFor();
  await button("Export").click();
  await page
    .locator('select[aria-label="Output resolution"]')
    .selectOption("m");
  await button("Studio").click();
  await page.locator("header .logo").click();
  await page.reload();
  await page.locator(".feature").waitFor();
  assert.match(await page.locator(".feature").innerText(), /Studio test/);
  await page.locator(".feature .more").click();
  await page.getByRole("menuitem", { name: "Add to favorites" }).click();
  await button("Favorites").click();
  assert.equal(await page.locator(".card").count(), 1);
  await page.locator(".cards .more").click();
  await page.getByRole("menuitem", { name: "Archive project" }).click();
  await button("Archive").click();
  await page.locator(".cards .more").click();
  await page.getByRole("menuitem", { name: "Restore project" }).click();
  await button("All projects").click();
  await page.getByPlaceholder("Search projects…").fill("Studio test");
  await page.locator(".card").click();
  await page.locator(".stage").waitFor();
  assert.equal(await page.locator(".scenes>button").count(), 2);
  assert.deepEqual(errors, []);
  console.log(
    "Library, scene editing, workspace switching, settings and reload passed",
  );
} finally {
  await browser.close();
}
