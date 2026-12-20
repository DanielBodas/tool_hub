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
  assert.equal(await page.locator('link[rel="apple-touch-startup-image"]').count(), 1);
  assert.match(await page.locator('meta[name="viewport"]').getAttribute("content"), /viewport-fit=cover/);
  const manifest = await (await page.request.get("/manifest.json")).json();
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/dashboard");
  assert.equal(manifest.theme_color, undefined, "the install manifest must not force dark chrome in light mode");

  // WebKit can exercise layout but does not draw the native iOS status bar.
  // Simulate the insets WebKit reports when iOS does or doesn't reserve it.
  for (const [scheme, expected, theme] of [["light", "rgb(255, 255, 255)", "#ffffff"], ["dark", "rgb(17, 24, 39)", "#111827"]]) {
    await page.emulateMedia({ colorScheme: scheme });
    assert.equal(await page.locator(`meta[name="theme-color"][media="(prefers-color-scheme: ${scheme})"]`).getAttribute("content"), theme);
    for (const inset of [0, 47]) {
      await page.evaluate(top => document.documentElement.style.setProperty("--app-safe-area-top", top + "px"), inset);
      const shell = await header.evaluate(el => ({
        top: el.getBoundingClientRect().top,
        height: el.getBoundingClientRect().height,
        contentTop: el.firstElementChild.getBoundingClientRect().top,
        background: getComputedStyle(el).backgroundColor,
        image: getComputedStyle(el).backgroundImage,
        canvas: getComputedStyle(document.documentElement).backgroundColor,
        scrollPadding: getComputedStyle(document.documentElement).scrollPaddingTop,
      }));
      assert.deepEqual(shell, {
        top: 0, height: 40 + inset, contentTop: inset,
        background: expected, image: "none", canvas: expected, scrollPadding: 40 + inset + "px",
      });
    }
  }
  await page.evaluate(() => document.documentElement.style.removeProperty("--app-safe-area-top"));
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
