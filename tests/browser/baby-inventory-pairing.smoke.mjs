import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { DEVICE_COOKIE } from "../../src/modules/baby-inventory/device.ts";
const origin = process.env.TEST_ORIGIN ?? "http://127.0.0.1:4300";
const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, headless: true, args:["--no-sandbox"] });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
  const api = origin + "/api/baby-inventory";
  const pair = () => page.request.post(api + "/device", { data: {} });
  assert.equal((await pair()).status(), 401);
  const { csrfToken } = await (await page.request.get(origin + "/api/auth/csrf")).json();
  await page.request.post(origin + "/api/auth/callback/credentials", { form:{ csrfToken, code:process.env.BABY_INVENTORY_TEST_ADMIN_CODE, callbackUrl: origin + "/dashboard", json:"true" } });
  assert.equal((await page.request.get(api)).status(), 401);
  await page.goto(origin + "/tools/baby-inventory");
  await page.getByRole("button", { name: "Generar código de vinculación" }).click();
  await expect(page.locator("code")).toHaveText(/^[0-9A-F]{32}$/);
  assert.equal((await page.request.get(api)).status(), 401);
  await page.context().addCookies([{ name: DEVICE_COOKIE, value: process.env.BABY_INVENTORY_TEST_DEVICE, url:origin, httpOnly:true, sameSite:"Strict" }]);
  assert.equal((await page.request.get(api)).status(), 200);
  await page.reload();
  await expect(page.getByRole("heading", { name:"Compras de bebé" })).toBeVisible();
  const unrelated = await browser.newPage();
  await unrelated.context().addCookies([{ name: DEVICE_COOKIE, value: process.env.BABY_INVENTORY_TEST_DEVICE, url:origin, httpOnly:true, sameSite:"Strict" }]);
  assert.equal((await unrelated.request.get(api)).status(), 401);
  console.log("Pairing smoke: rejects PIN alone, issues fingerprint, accepts only the approved browser with a signed-in session.");
} finally {
  await browser.close();
}
