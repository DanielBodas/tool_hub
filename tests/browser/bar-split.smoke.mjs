import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";

const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:4307";
assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname), "Run only against a local test instance.");
const code = process.env.BAR_SPLIT_TEST_CODE;
assert.ok(code?.length >= 24, "Use a local validation code.");
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: "dark", locale: "es-ES" });
  page.on("dialog", dialog => dialog.accept());
  const api = origin + "/api/bar-split";
  assert.equal((await page.request.get(api)).status(), 403);
  const { csrfToken } = await (await page.request.get(origin + "/api/auth/csrf")).json();
  await page.request.post(origin + "/api/auth/callback/credentials", { form: { csrfToken, code, callbackUrl: origin + "/dashboard", json: "true" } });
  assert.equal((await page.request.get(api)).status(), 200);
  assert.equal((await page.request.post(api, { data: {} })).status(), 403);
  await page.goto(origin + "/dashboard");
  await expect(page.getByRole("link", { name: "Abrir BarSplit" })).toBeVisible();
  await page.getByRole("link", { name: "Abrir BarSplit" }).click();
  await expect(page.getByRole("button", { name: "Nueva", exact: true })).toBeEnabled();
  const testName = "Prueba BarSplit " + Date.now();
  await page.getByRole("button", { name: "Nueva", exact: true }).click();
  await page.getByLabel("Nombre de la cuenta").fill(testName);
  await page.getByLabel("Participantes (opcional)").fill("Daniel, Ana, Pablo");
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await page.getByRole("button", { name: "Consumo", exact: true }).click();
  await page.getByLabel("Bebida o concepto").fill("Caña");
  await page.getByLabel("Precio unitario (€)").fill("2,50");
  await page.getByRole("button", { name: "Todos", exact: true }).click();
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(page.locator(".bs-total")).toContainText("7,50");
  await page.getByRole("button", { name: "Pagos", exact: true }).click();
  await page.getByRole("button", { name: "Pago", exact: true }).click();
  await page.getByLabel("Importe pagado (€)").fill("7,50");
  await page.getByRole("button", { name: "Guardar", exact: true }).click();
  await page.getByRole("button", { name: "Balance", exact: true }).click();
  await expect(page.getByText("Transferencia pendiente")).toHaveCount(2);
  await page.getByRole("button", { name: "Pagado", exact: true }).first().click();
  await expect(page.getByText("Transferencia pendiente")).toHaveCount(1);
  await page.getByRole("button", { name: "Pagado", exact: true }).first().click();
  await expect(page.getByText("¡Cuenta liquidada!")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Balance", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Balance", exact: true }).click();
  await expect(page.getByText("¡Cuenta liquidada!")).toBeVisible();
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ["Consumos", "Grupo", "Pagos", "Balance"]) {
      await page.getByRole("button", { name, exact: true }).click();
      const bounds = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight, vw: innerWidth, vh: innerHeight }));
      assert.ok(bounds.width <= bounds.vw + 1, `Horizontal overflow at ${width}px / ${name}`);
      assert.ok(bounds.height <= bounds.vh + 1, `Vertical overflow at ${width}px / ${name}`);
    }
  }
  const { bills } = await (await page.request.get(api)).json();
  const created = bills.find(b => b.name === testName);
  assert.ok(created);
  assert.equal(created.transfers.length, 2);
  const tokenRes = await page.request.get(origin + "/api/access/workspace?tool=bar-split");
  const scope = await tokenRes.json();
  const token = scope.token ?? scope.workspace?.token;
  assert.ok(token);
  const headers = { "x-toolhub-workspace": token };
  assert.equal((await page.request.put(api, { data: { ...created, revision: created.revision - 1 }, headers })).status(), 409);
  assert.equal((await page.request.delete(api, { data: { id: created.id, revision: created.revision }, headers })).status(), 200);
  console.log("BarSplit: login, discovery, persistence, scoped writes, revision conflicts, settlement and responsive layout passed.");
} finally { await browser.close(); }
