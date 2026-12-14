// HU-01, HU-02 y HU-03 en pantalla, a 1440 px (computadora) y 390 px (celular).

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { insertarPieza, limpiar, TEXTO_OK } from "./datos";

test.describe.configure({ mode: "serial" });

// 3 borradores y 2 aprobadas en los próximos días.
test.beforeAll(async () => {
  const ig = await limpiar();
  const en = (dias: number) => new Date(Date.now() + dias * 24 * 3600 * 1000);
  for (const [estado, dias] of [["borrador", 1], ["borrador", 2], ["borrador", 3], ["aprobada", 2], ["aprobada", 1]] as const) {
    await insertarPieza(ig, estado, en(dias), TEXTO_OK);
  }
});

test("HU-01 CA1: al abrir el panel llego a Inicio de la última marca usada (Markana la primera vez)", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/markana\/inicio$/);
  await expect(page.getByRole("heading", { level: 1, name: "Inicio" })).toBeVisible();
});

test("HU-03: las 5 tarjetas con sus datos", async ({ page }) => {
  await page.goto("/markana/inicio");
  for (const t of ["por-revisar", "proximas", "paquetes", "gasto", "alternativas"]) {
    await expect(page.getByTestId(`tarjeta-${t}`)).toBeVisible();
  }
  await expect(page.getByTestId("tarjeta-por-revisar")).toContainText("3");
  await expect(page.getByTestId("proxima")).toHaveCount(2);
  await expect(page.getByTestId("gasto-modelos")).toHaveText("US$0.00");
  await expect(page.getByTestId("sin-plan")).toHaveCount(0);
});

test("HU-03 CA3: Por revisar lleva a Semana filtrada por borrador", async ({ page }) => {
  await page.goto("/markana/inicio");
  await page.getByTestId("tarjeta-por-revisar").click();
  await expect(page).toHaveURL(/\/markana\/semana\?estado=borrador$/);
  await expect(page.getByTestId("semana")).toHaveAttribute("data-filtro", "borrador");
});

test("estilo del libro de marca: Fredoka en títulos, DM Sans en textos, verde Markana de acento", async ({ page }) => {
  await page.goto("/markana/inicio");
  const h1 = page.getByRole("heading", { level: 1 });
  expect(await h1.evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/Fredoka/i);
  expect(await h1.evaluate((e) => getComputedStyle(e).textTransform)).toBe("uppercase");
  expect(await h1.evaluate((e) => getComputedStyle(e).color)).toBe("rgb(18, 145, 107)");
  expect(await page.locator("body").evaluate((e) => getComputedStyle(e).fontFamily)).toMatch(/DM Sans/i);
  const borde = await page.locator("header").evaluate((e) => getComputedStyle(e).borderBottomColor);
  expect(borde).toBe("rgb(52, 194, 154)");
});

test("HU-02 CA1, CA4 y CA5: cambio a la consultora en la misma pantalla, está apagada y se recuerda", async ({ page, context }) => {
  await page.goto("/markana/semana");
  const selector = page.getByTestId("selector-marca");
  await selector.locator("summary").click();
  await selector.getByRole("link", { name: /Consultora de TI/ }).click();

  await expect(page).toHaveURL(/\/consultora\/semana$/);
  await expect(page.getByTestId("marca-apagada")).toContainText("Esta marca está apagada");
  await expect(selector.locator("summary")).toContainText("Apagada");
  await expect(page.getByTestId("semana")).toHaveCount(0);

  await page.getByRole("link", { name: "Ir a Ajustes" }).click();
  await expect(page).toHaveURL(/\/consultora\/ajustes$/);
  await expect(page.getByRole("heading", { level: 1, name: "Ajustes" })).toBeVisible();

  // La API de la marca apagada responde 423.
  const api = await page.request.get("/api/consultora/inicio");
  expect(api.status()).toBe(423);

  // Cookie de 365 días: al volver a entrar abre en la consultora.
  const cookie = (await context.cookies()).find((c) => c.name === "marca");
  expect(cookie?.value).toBe("consultora");
  expect(cookie!.expires * 1000 - Date.now()).toBeGreaterThan(364 * 24 * 3600 * 1000);
  await page.goto("/");
  await expect(page).toHaveURL(/\/consultora\/inicio$/);

  // Vuelve a Markana para no afectar a las otras pruebas.
  await page.goto("/markana/inicio");
});

test("HU-02: una marca desconocida no existe", async ({ page }) => {
  const r = await page.goto("/otra/inicio");
  expect(r?.status()).toBe(404);
  const api = await page.request.get("/api/otra/semana");
  expect(api.status()).toBe(404);
  expect((await api.json()).error.codigo).toBe("MARCA_DESCONOCIDA");
});

test("la pantalla cabe en el ancho sin desplazamiento lateral", async ({ page }) => {
  await page.goto("/markana/inicio");
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(sobra).toBeLessThanOrEqual(0);
});

test("HU-01 CA5: el código que descarga el navegador no trae claves", async () => {
  const claves = ["POSTGRES_PASSWORD", "CLAVE_PANEL_MARKANA", "CLAVE_PANEL_CONSULTORA", "CLAVE_WORKER_MARKANA"]
    .map((n) => process.env[n])
    .filter((v): v is string => !!v);
  const nombres = /DB_PASS|OPENCODE_KEY|APIFY_TOKEN|IG_TOKEN|FB_PAGE_TOKEN|CORREO_DUENO|dueno@ejemplo\.com/;

  const archivos: string[] = [];
  const recorrer = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const ruta = join(dir, f);
      if (statSync(ruta).isDirectory()) recorrer(ruta);
      else archivos.push(ruta);
    }
  };
  recorrer(join(import.meta.dirname, "..", ".next", "static"));
  expect(archivos.length).toBeGreaterThan(0);
  for (const a of archivos) {
    const texto = readFileSync(a, "utf8");
    for (const c of claves) expect(texto.includes(c), `${a} contiene una clave`).toBe(false);
    expect(nombres.test(texto), `${a} menciona un secreto`).toBe(false);
  }
});
