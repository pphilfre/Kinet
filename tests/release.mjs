import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const btn = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const title = (t) => p.getByTitle(t, { exact: true }).first().click();
  await p.goto("http://localhost:5173");
  await p.locator(".project>button").click();
  await p.getByText("The trapezoidal rule", {exact:true}).click();
  await title("Duplicate clip");
  await title("Undo sequence");
  assert.equal(await p.locator(".shot").count(), 1);
  await title("Redo sequence");
  assert.equal(await p.locator(".shot").count(), 2);
  await title("Remove clip");
  await title("Trim preview");
  await p.getByLabel("Out", { exact: true }).press("Home");
  await p.getByLabel("Out", { exact: true }).press("PageUp");
  await btn("Save new clip");
  await p.locator(".running").waitFor();
  await p.reload();
  await p.locator(".asset").nth(1).waitFor({ timeout: 40000 });
  console.log("recovered trim", await p.locator(".asset").first().innerText());
  await title("Find and replace");
  await p.locator(".cm-search input").first().fill("curve");
  await p.keyboard.press("Escape");
  await btn("Save clip");
  await p.locator("dialog .accept").click();
  await btn("Cancel");
  await p.locator(".running").waitFor({ state: "hidden" });
  await p.getByText("Render cancelled.", { exact: true }).waitFor();
  await title("orbit.py");
  await btn("Play scene");
  await p.locator("dialog .accept").click();
  await p.waitForFunction(() =>
    document.querySelector(".output").innerText.includes("Orbit · 480p"),
  );
  await p.screenshot({ path: ".test/compact.png" });
  await btn("Sign in");
  await p.locator(".dialog input").first().waitFor();
  await title("Close");
  console.log(
    "Undo, redo, trim, recovery, search, cancel, rerender, account dialog passed",
    errors,
  );
  assert.equal(errors.length, 0);
} finally {
  await b.close();
}
