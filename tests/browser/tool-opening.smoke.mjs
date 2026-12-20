import assert from "node:assert/strict";
import { expect, webkit, devices } from "@playwright/test";

const URL = process.env.TEST_ORIGIN ?? "http://127.0.0.1:4300";
const tools = [
  ["baby-inventory", "Inventario y ofertas de bebé"],
  ["baby-leave-planner", "Permiso de Nacimiento"],
  ["baby-weight-tracker", "Seguimiento de Peso"],
  ["finance-tracker", "Gestor Financiero"],
  ["job-offer-evaluator", "Evaluador de Ofertas de Empleo"],
];

function deferred() {
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  return { wait, release };
}

async function waitForSignal(signal, label) {
  let timer;
  try {
    await Promise.race([
      signal.wait,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label)), 10000); }),
    ]);
  } finally { clearTimeout(timer); }
}

const browser = await webkit.launch();
try {
  const context = await browser.newContext({ ...devices["iPhone 14"], baseURL: URL });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const { csrfToken } = await (await page.request.get("/api/auth/csrf")).json();
    await page.request.post("/api/auth/callback/credentials", {
      form: { csrfToken, code: process.env.BABY_INVENTORY_TEST_ADMIN_CODE ?? "1234", callbackUrl: URL + "/dashboard", json: "true" },
    });

    for (const [id, label] of tools) {
      const url = `/tools/${id}`;
      const api = `**/api/${id}`;
      const request = deferred();
      const response = deferred();
      const handle = async route => {
        if (route.request().method() !== "GET") return route.fulfill({ json: { success: true } });
        request.release();
        await response.wait;
        return route.continue();
      };
      await page.route(api, handle);
      await page.goto("/dashboard");
      const feedback = page.getByTestId("tool-opening-feedback");
      await page.getByRole("link", { name: `Abrir ${label}`, exact: true }).click();
      try { await waitForSignal(request, `No initial request for ${id}`); }
      catch (error) {
        console.error(id, page.url(), errors, await page.locator("body").ariaSnapshot());
        throw error;
      }
      // The route has switched to the module, but the client request is still in flight.
      await expect(page.locator('[data-tool-opening="data"]')).toHaveCount(1);
      await expect(feedback).toBeVisible();
      await expect(page.locator(".hub-loading:visible")).toHaveCount(1);
      await expect(feedback.getByRole("status")).toHaveText("Cargando…");
      await expect(page.getByTestId("app-header").getByRole("link", { name: "Volver al panel principal" })).toBeVisible();
      const before = await feedback.elementHandle();
      response.release();
      await expect(feedback).toBeHidden();
      await expect(page.locator(".hub-loading:visible")).toHaveCount(0);
      assert.ok(await before.evaluate(el => el.isConnected), "only visibility changes; no replacement splash");
      await page.unroute(api, handle);
      assert.equal(new globalThis.URL(page.url()).pathname, url);
    }
    assert.deepEqual(errors, []);
    // A gate, rather than a loader, is the final state for unsigned visitors.
    const visitor = await browser.newContext({ ...devices["iPhone 14"], baseURL: URL });
    try {
      const privatePage = await visitor.newPage();
      await privatePage.goto("/tools/baby-inventory");
      await expect(privatePage.getByRole("heading", { name: "Inventario y ofertas de bebé" })).toBeVisible();
      await expect(privatePage.getByTestId("tool-opening-feedback")).toBeHidden();
    } finally { await visitor.close(); }

    // Probe the route → data handoff by delaying the document stream at the boundary.
    // The local route fallback is prefetched before the click; only the full RSC payload waits.
    const url = "/tools/baby-inventory";
    const routeRelease = deferred();
    const dataRelease = deferred();
    const apiStarted = deferred();
    const boundary = await context.newPage();
    await boundary.route(u => u.pathname === url, async route => {
      const headers = route.request().headers();
      const prefetch = headers["next-router-prefetch"] || headers["next-router-segment-prefetch"];
      if (headers.rsc && !prefetch) {
        await routeRelease.wait;
      }
      return route.continue();
    });
    await boundary.route("**/api/baby-inventory", async route => {
      apiStarted.release();
      await dataRelease.wait;
      return route.continue();
    });
    const prefetchSeen = boundary.waitForResponse(res =>
      new globalThis.URL(res.url()).pathname === url && !!(res.request().headers()["next-router-prefetch"] || res.request().headers()["next-router-segment-prefetch"]),
    {timeout: 6500}).then(() => true, () => false);
    await boundary.goto("/dashboard");
    const go = boundary.getByRole("link", { name: "Abrir Inventario y ofertas de bebé" });
    await go.waitFor();
    await go.scrollIntoViewIfNeeded();
    const prefetched = await prefetchSeen;
    await go.click();
    if (prefetched) {
      const display = boundary.getByTestId("tool-opening-feedback");
      await expect(display).toBeVisible();
      await expect(boundary.locator('[data-tool-opening="route"]')).toHaveCount(1);
      const old = await display.elementHandle();
      routeRelease.release();
      await waitForSignal(apiStarted, "Tool data did not start after the route resolved");
      await expect(boundary.locator('[data-tool-opening="data"]')).toHaveCount(1);
      assert.ok(await old.evaluate(el => el === document.querySelector('[data-testid="tool-opening-feedback"]')),
        "route fallback and module data must never create two loading screens");
      await expect(display).toBeVisible();
      dataRelease.release();
      await expect(display).toBeHidden();
    } else {
      routeRelease.release();
      dataRelease.release();
    }
    console.log("One shared opening screen verified for five tools" + (prefetched ? " and the route-to-data handoff." : ". Route prefetch was not exposed in this run."));
  } finally { await context.close(); }
} finally { await browser.close(); }
