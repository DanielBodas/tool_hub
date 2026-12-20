import assert from "node:assert/strict";
import { webkit, devices } from "@playwright/test";

// Read-only browser smoke check against a local app; no access cookies or database writes.
const browser = await webkit.launch();
try {
  const context = await browser.newContext({ ...devices["iPhone 14"], baseURL: process.env.TEST_ORIGIN ?? "http://127.0.0.1:4300" });
  const page = await context.newPage();
  const header = page.getByTestId("app-header");
  await page.goto("/login");
  await page.getByTestId("startup-splash").waitFor({ state: "hidden" });
  await header.waitFor();
  assert.equal(await page.locator('meta[name="apple-mobile-web-app-status-bar-style"]').count(), 0);
  assert.equal(await page.locator('meta[name="apple-mobile-web-app-capable"]').getAttribute("content"), "yes");
  const startupLinks = page.locator('link[rel="apple-touch-startup-image"]');
  assert.equal(await startupLinks.count(), 8);
  const classic = await page.locator('link[rel="apple-touch-startup-image"][href*="/classic"]').getAttribute("href");
  const splash = await page.request.get(classic);
  assert.equal(splash.headers()["content-type"], "image/png");
  const png = await splash.body();
  assert.equal(png.readUInt32BE(16), 1170);
  assert.equal(png.readUInt32BE(20), 2532);
  assert.match(await page.locator('meta[name="viewport"]').getAttribute("content"), /viewport-fit=cover/);
  const manifest = await (await page.request.get("/manifest.json")).json();
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/dashboard");
  assert.equal(manifest.theme_color, undefined, "the install manifest must not force dark chrome in light mode");

  // The host has no native iOS status bar. Read the actual installed-mode
  // rule from the built CSS and force its value to test the layout geometry.
  const clearance = await page.evaluate(() => {
    function find(rules, conditions = []) {
      for (const rule of rules) {
        const value = rule.style?.getPropertyValue("--app-status-clearance").trim();
        if (value && conditions.some(c => /display-mode:\s*standalone/.test(c)) &&
            conditions.some(c => /-webkit-touch-callout:\s*none/.test(c))) return value;
        if (rule.cssRules) {
          const nested = find(rule.cssRules, [...conditions, rule.conditionText ?? ""]);
          if (nested) return nested;
        }
      }
      return null;
    }
    for (const sheet of document.styleSheets) {
      const match = find(sheet.cssRules);
      if (match) return match;
    }
    return null;
  });
  assert.ok(clearance, "installed iPhone clearance must be present in built CSS");
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement)
    .getPropertyValue("--app-status-clearance").trim()), "0px", "no extra space in a browser tab");
  for (const [scheme, expected, theme] of [["light", "rgb(255, 255, 255)", "#ffffff"], ["dark", "rgb(17, 24, 39)", "#111827"]]) {
    await page.emulateMedia({ colorScheme: scheme });
    assert.equal(await page.locator(`meta[name="theme-color"][media="(prefers-color-scheme: ${scheme})"]`).getAttribute("content"), theme);
    const cases = [
      { inset: 0, extra: 0, installed: false },
      { inset: 47, extra: 0, installed: false },
      { inset: 0, extra: 24, installed: true }, // system bar outside the web view
      { inset: 20, extra: 24, installed: true },
      { inset: 47, extra: 21, installed: true },
      { inset: 59, extra: 9, installed: true },
      { inset: 62, extra: 6, installed: true },
      { inset: 68, extra: 4, installed: true },
    ];
    for (const { inset, extra, installed } of cases) {
      await page.evaluate(([top, guard]) => {
        document.documentElement.style.setProperty("--app-safe-area-top", top + "px");
        document.documentElement.style.setProperty("--app-status-clearance", guard);
      }, [inset, installed ? clearance : "0px"]);
      const shell = await header.evaluate(el => ({
        top: el.getBoundingClientRect().top,
        height: el.getBoundingClientRect().height,
        contentTop: el.firstElementChild.getBoundingClientRect().top,
        workspaceTop: document.querySelector("#app-workspace").getBoundingClientRect().top,
        background: getComputedStyle(el).backgroundColor,
        image: getComputedStyle(el).backgroundImage,
        canvas: getComputedStyle(document.documentElement).backgroundColor,
        scrollPadding: getComputedStyle(document.documentElement).scrollPaddingTop,
      }));
      const start = inset + extra;
      assert.deepEqual(shell, {
        top: 0, height: 40 + start, contentTop: start, workspaceTop: 40 + start,
        background: expected, image: "none", canvas: expected, scrollPadding: 40 + start + "px",
      });
    }
  }
  await page.evaluate(() => {
    document.documentElement.style.removeProperty("--app-safe-area-top");
    document.documentElement.style.removeProperty("--app-status-clearance");
  });
  await header.evaluate(el => { el.dataset.persistenceCheck = "same-node"; });
  const headerSize = (await header.boundingBox()).height;
  for (const id of ["baby-leave-planner", "baby-weight-tracker", "finance-tracker", "job-offer-evaluator", "baby-inventory"]) {
    await page.goto("/tools/" + id);
    await page.getByTestId("startup-splash").waitFor({ state: "hidden" });
    await header.getByRole("link", { name: "Volver al panel principal" }).waitFor();
    assert.equal(await header.count(), 1);
    assert.equal((await header.boundingBox()).height, headerSize);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await header.evaluate(el => { el.dataset.persistenceCheck = "same-node"; });
    await header.getByRole("link", { name: "Volver al panel principal" }).click();
    // Wait for the final login route, not the intermediate protected dashboard.
    await page.waitForURL(url => url.pathname === "/login");
    assert.equal(await header.getAttribute("data-persistence-check"), "same-node");
    assert.equal(await page.getByTestId("startup-splash").count(), 0);
  }
  await context.close();
  console.log("PWA shell smoke passed");
} finally {
  await browser.close();
}
