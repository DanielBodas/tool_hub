import assert from "node:assert/strict";
import { webkit, devices } from "@playwright/test";

// Read-only browser smoke check against a local app; no access cookies or database writes.
const browser = await webkit.launch();
try {
  const context = await browser.newContext({ ...devices["iPhone 14"], baseURL: "http://127.0.0.1:4300" });
  const page = await context.newPage();
  const header = page.getByTestId("app-header");
  await page.goto("/login");
  await page.getByTestId("startup-splash").waitFor({ state: "hidden" });
  await header.waitFor();
  await header.evaluate(el => { el.dataset.persistenceCheck = "same-node"; });
  const headerSize = (await header.boundingBox()).height;
  for (const id of ["baby-leave-planner", "baby-weight-tracker", "finance-tracker", "job-offer-evaluator"]) {
    await page.goto("/tools/" + id);
    await page.getByTestId("startup-splash").waitFor({ state: "hidden" });
    await header.getByRole("link", { name: "Volver al panel principal" }).waitFor();
    assert.equal(await header.count(), 1);
    assert.equal((await header.boundingBox()).height, headerSize);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await header.evaluate(el => { el.dataset.persistenceCheck = "same-node"; });
    await header.getByRole("link", { name: "Volver al panel principal" }).click();
    await page.waitForURL(/\/login|\/dashboard/);
    assert.equal(await header.getAttribute("data-persistence-check"), "same-node");
    assert.equal(await page.getByTestId("startup-splash").count(), 0);
  }
  await context.close();
  console.log("PWA shell smoke passed");
} finally {
  await browser.close();
}
