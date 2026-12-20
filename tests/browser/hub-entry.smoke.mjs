import assert from "node:assert/strict";
import { expect, webkit, devices } from "@playwright/test";

const baseURL = process.env.TEST_ORIGIN ?? "http://127.0.0.1:4300";
const browser = await webkit.launch();
try {
  for (const [width, height, colorScheme] of [[320, 620, "light"], [390, 844, "dark"], [1280, 800, "light"]]) {
    const mobile = width < 600;
    const context = await browser.newContext({
      ...(mobile ? devices["iPhone 14"] : {}),
      baseURL, viewport: { width, height }, colorScheme,
    });
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await page.goto("/");
      await page.waitForURL(/\/login$/);
      await expect(page.getByRole("heading", { name: "Entrar en ToolHub" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Entrar con Google" })).toBeVisible();
      const entryStyle = await page.evaluate(() => {
        const card = (selector) => {
          const css = getComputedStyle(document.querySelector(selector));
          return [css.borderRadius, css.borderTopColor, css.color, css.backgroundImage];
        };
        return { intro: card(".hub-entry-intro"), access: card(".hub-entry-access") };
      });
      assert.deepEqual(entryStyle.intro, entryStyle.access, "Both entry panels share shape, border and text color");

      await expect(page.getByTestId("startup-splash")).toHaveCount(0);
      if (process.env.HUB_SCREENSHOTS) await page.screenshot({path: `${process.env.HUB_SCREENSHOTS}-${width}-login.png`});
      await page.getByRole("button", { name: "Código", exact: true }).click();
      const code = page.getByLabel("Código de acceso");
      await code.fill("incorrecto");
      await page.getByRole("button", { name: "Entrar con código" }).click();
      await expect(page.locator("#hub-entry-error")).toHaveText("El código no es correcto.");
      const windowWidth = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      assert.ok(windowWidth, `login overflows at ${width}px`);
      await code.fill(process.env.BABY_INVENTORY_TEST_ADMIN_CODE ?? "1234");
      await page.getByRole("button", { name: "Entrar con código" }).click();
      await page.waitForURL(/\/dashboard$/);
      await expect(page.getByRole("heading", { name: "Tus herramientas" })).toBeVisible();
      const search = page.getByRole("searchbox", { name: "Buscar herramienta" });
      await expect(search).toHaveCount(1);
      const baby = "Inventario y ofertas de bebé";
      await page.getByRole("button", { name: `Favorito: ${baby}` }).click();
      await page.getByRole("button", { name: /^Favoritas/ }).click();
      const openBaby = page.getByRole("link", { name: `Abrir ${baby}` });
      await expect(openBaby).toBeVisible();
      const row = await page.locator(".hub-tool-card").first().boundingBox();
      const appHeader = await page.getByTestId("app-header").boundingBox();
      assert.ok(row.y - (appHeader.y + appHeader.height) <= (mobile ? 125 : 155),
        `first card is near the top at ${width}px`);

      await expect(page.getByRole("link", { name: /^Abrir / })).toHaveCount(1);
      await page.getByRole("button", { name: "Favoritas", exact: true }).click();
      await search.fill("bebe");
      await expect(openBaby).toBeVisible();
      await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
      await page.getByLabel("Filtros y vista").click();
      const category = page.getByRole("combobox", { name: "Categoría", exact: true });
      const selectStyle = await category.evaluate(el => ({
        appearance: getComputedStyle(el).appearance,
        background: getComputedStyle(el).backgroundColor,
      }));
      assert.equal(selectStyle.appearance, "none", "use the hub's contrasting select surface in WebKit");
      assert.equal(selectStyle.background, colorScheme === "dark" ? "rgb(17, 24, 39)" : "rgb(255, 255, 255)");
      await category.selectOption("Familia");
      await expect(page.getByRole("link", { name: /^Abrir / })).toHaveCount(1);
      await category.selectOption("");
      await page.getByLabel("Filtros y vista").click();
      if (process.env.HUB_SCREENSHOTS) await page.screenshot({path: `${process.env.HUB_SCREENSHOTS}-${width}-dashboard.png`});
      await page.getByLabel("Filtros y vista").click();
      await page.getByRole("button", { name: "Lista", exact: true }).click();
      await expect(page.locator(".hub-tool-grid")).toHaveAttribute("data-view", "list");
      await page.getByLabel("Filtros y vista").click();
      await openBaby.click();
      await page.waitForURL(/\/tools\/baby-inventory$/);
      await page.getByRole("link", { name: "Volver al panel principal" }).click();
      await page.waitForURL(/\/dashboard$/);
      await expect(page.getByRole("link", { name: `Volver a ${baby}` })).toBeVisible();
      await expect(page.locator(".hub-tool-grid")).toHaveAttribute("data-view", "list");
      const logoIds = await page.locator("svg defs [id]").evaluateAll(elements => elements.map(el => el.id));
      assert.equal(logoIds.length, new Set(logoIds).size);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `dashboard overflows at ${width}px`);
      assert.deepEqual(errors, []);
    } finally { await context.close(); }
  }
  console.log("New hub: PIN flow, search, filters, favorites, view and recent access passed at 320, 390 and 1280px in WebKit.");
} finally {
  await browser.close();
}
