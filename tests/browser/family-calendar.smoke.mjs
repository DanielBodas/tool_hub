import assert from "node:assert/strict";
import { chromium, webkit, devices, expect } from "@playwright/test";

const baseURL = process.env.TEST_ORIGIN ?? "http://127.0.0.1:4300";
const useWebkit = process.env.FAMILY_WEBKIT === "1";
const browser = await (useWebkit ? webkit : chromium).launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH && !useWebkit
  ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ["--no-sandbox"] } : {});
const path = "/api/family-calendar";
const settings = { ...(useWebkit ? devices["iPhone 14"] : {}), baseURL };
async function login(page) {
  await page.goto("/login");
  await page.getByRole("button", { name: "Código", exact: true }).click();
  await page.getByLabel("Código de acceso").fill(process.env.TEST_ADMIN_CODE ?? "4567");
  await page.getByRole("button", { name: "Entrar con código" }).click();
  await page.waitForURL(/\/dashboard$/);
}
const headers = { "Content-Type": "application/json" };
const sizeOK = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
try {
  const context = await browser.newContext({ ...settings, viewport: { width: 320, height: 680 } });
  const second = await browser.newContext({ ...settings, viewport: { width: 390, height: 844 }, colorScheme: "dark" });
  const page = await context.newPage();
  const other = await second.newPage();
  const errorList = [];
  page.on("pageerror", e => errorList.push(e.message));
  assert.equal((await context.request.get(path)).status(), 401);
  assert.equal((await context.request.put(path, { headers, data: {} })).status(), 401);
  await login(page);
  await page.getByRole("link", { name: "Abrir Calendario familiar" }).click();
  await page.waitForURL(/\/tools\/family-calendar$/);
  await expect(page.getByRole("region", { name: "Calendario familiar" })).toBeVisible();
  assert.ok(await sizeOK(page), "Week does not overflow a 320 px viewport");
  const initial = await (await context.request.get(path)).json();
  assert.equal(initial.revision, null);
  const settingsButton = page.getByRole("button", { name: "Horario habitual" });
  await settingsButton.click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Válido desde").fill("2026-01-01");
  await dialog.getByLabel("Lunes").selectOption("office");
  await dialog.getByLabel("Martes").selectOption("remote");
  await dialog.getByLabel("Miércoles").selectOption("office");
  await dialog.getByLabel("Jueves").selectOption("remote");
  await dialog.getByLabel("Viernes").selectOption("office");
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dialog).not.toBeVisible();
  await settingsButton.click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cristina", exact: true }).click();
  await dialog.getByLabel("Válido desde").fill("2026-01-01");
  await dialog.getByLabel("Lunes").selectOption("office");
  await dialog.getByLabel("Martes").selectOption("office");
  await dialog.getByLabel("Miércoles").selectOption("remote");
  await dialog.getByLabel("Jueves").selectOption("remote");
  await dialog.getByLabel("Viernes").selectOption("office");
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByText("Ambos en oficina", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: /Daniel, .*Teletrabajo/ }).first().click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Vacaciones" }).click();
  await dialog.getByRole("button", { name: "Aplicar a varios días" }).click();
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth), "Date fields fit a 320 px dialog");
  const from = await dialog.getByLabel("Desde").inputValue();
  const next = new Date(Date.parse(from + "T12:00:00Z") + 86400000).toISOString().slice(0, 10);
  await dialog.getByLabel("Hasta").fill(next);
  await dialog.getByLabel("Nota").fill("Ejemplo, viaje familiar");
  await dialog.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("button", { name: /Daniel, .*Vacaciones.*Ejemplo/ })).toHaveCount(2);
  if (process.env.FAMILY_SHOTS) await page.screenshot({ path: process.env.FAMILY_SHOTS + "-week.png" });
  const saved = await (await context.request.get(path)).json();
  assert.equal(saved.overrides.daniel[next].status, "vacation");
  assert.equal(saved.schedules.cristina[0].days[0], "office");
  assert.equal((await context.request.put(path, { headers, data: initial })).status(), 409);
  assert.equal((await context.request.put(path, { headers, data: { ...saved, schedules: {} } })).status(), 400);

  await login(other);
  await other.goto("/tools/family-calendar");
  await expect(other.getByRole("button", { name: /Daniel, .*Vacaciones.*Ejemplo/ })).toHaveCount(2);
  await other.getByRole("button", { name: "Mes", exact: true }).click();
  assert.ok(await sizeOK(other), "Month does not overflow at 390 px");
  await other.getByRole("button", { name: "Mes siguiente" }).click();
  await other.getByRole("button", { name: "Mes anterior" }).click();
  if (process.env.FAMILY_SHOTS) await other.screenshot({ path: process.env.FAMILY_SHOTS + "-month.png" });
  await other.getByRole("button", { name: /Daniel: Vacaciones/ }).first().click();
  await other.getByRole("button", { name: /Daniel, .*Vacaciones.*Ejemplo/ }).first().click();
  await other.getByRole("button", { name: "Volver al horario habitual" }).click();
  await expect(other.getByRole("dialog")).not.toBeVisible();
  await page.getByRole("button", { name: "Actualizar", exact: true }).click();
  await expect(page.getByRole("button", { name: /Daniel, .*Vacaciones.*Ejemplo/ })).toHaveCount(1);

  await page.reload();
  await expect(page.getByRole("button", { name: /Daniel, .*Vacaciones.*Ejemplo/ })).toHaveCount(1);
  assert.deepEqual(errorList, []);
  console.log(`Family Calendar: login, two devices, schedule, exceptions, responsive dates, month, persistence and conflicts passed in ${useWebkit ? "WebKit" : "Chromium"}.`);
} finally { await browser.close(); }
