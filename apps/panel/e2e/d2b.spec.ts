// D2b en pantalla, a 1440 y 390 px: Publicar con los paquetes para publicar a mano (HU-25).

import { expect, test } from "@playwright/test";
import { conAdmin, limpiar, TEXTO_OK } from "./datos";
import { IMAGEN_PRUEBA } from "./preparar";

test.describe.configure({ mode: "serial" });

const HORA = 3600_000;
let google: string;
let tiktok: string;

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await limpiar();
  [google, tiktok] = await conAdmin(async (c) => {
    const { rows: cuentas } = await c.query(
      `insert into cuentas_sociales (red, handle, publica_auto) values
         ('google_business', 'Markana Café', false), ('tiktok', '@markana_cafe', false) returning id, red`,
    );
    const de = (red: string) => cuentas.find((r) => r.red === red).id;
    const ins = (cuenta: string, cuando: Date, archivo: string | null, formato = "post") =>
      c
        .query(
          `insert into piezas (cuenta_social_id, formato, estado, programada_para, texto, archivo)
           values ($1, $2, 'aprobada', $3, $4, $5) returning id`,
          [cuenta, formato, cuando, TEXTO_OK, archivo],
        )
        .then((r) => r.rows[0].id as string);
    const g = await ins(de("google_business"), new Date(Date.now() - 2 * HORA), IMAGEN_PRUEBA);
    const t = await ins(de("tiktok"), new Date(Date.now() + 26 * HORA), IMAGEN_PRUEBA, "historia");
    // Instagram publica sola: no es paquete.
    const { rows } = await c.query(`select id from cuentas_sociales where red = 'instagram'`);
    await ins(rows[0].id, new Date(Date.now() + 3 * HORA), null);
    return [g, t];
  });
});

test("lista los paquetes con el vencido arriba en ámbar y su vista previa", async ({ page }) => {
  await page.goto("/markana/publicar");
  await expect(page.getByRole("heading", { name: "Publicar", level: 1 })).toBeVisible();
  const paquetes = page.getByTestId("paquete");
  await expect(paquetes).toHaveCount(2);
  await expect(paquetes.nth(0)).toHaveAttribute("data-id", google);
  await expect(paquetes.nth(0)).toHaveAttribute("data-vencido", "true");
  await expect(paquetes.nth(0).getByTestId("vencido")).toHaveText("Vencido");
  await expect(paquetes.nth(1)).toHaveAttribute("data-id", tiktok);
  await expect(paquetes.nth(1).getByTestId("vencido")).toHaveCount(0);
  // Google Business, sin hashtags; TikTok, con ellos.
  await expect(paquetes.nth(0).getByTestId("texto-paquete")).not.toContainText("#MarkanaCafe");
  await expect(paquetes.nth(1).getByTestId("texto-paquete")).toContainText("#MarkanaCafe #CoffeeCart");
  // La vista previa carga de verdad.
  const img = paquetes.nth(1).locator("img");
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(90);
});

test("CA2: Copiar texto deja el texto con sus hashtags en el portapapeles", async ({ page }) => {
  await page.goto("/markana/publicar");
  const p = page.locator(`[data-id="${tiktok}"]`);
  await p.getByRole("button", { name: "Copiar texto" }).click();
  await expect(p.getByRole("button", { name: "¡Copiado!" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(TEXTO_OK);
});

test("Descargar baja el archivo con el nombre markana_AAAAMMDD_HHMM_red", async ({ page }) => {
  await page.goto("/markana/publicar");
  const p = page.locator(`[data-id="${tiktok}"]`);
  const [descarga] = await Promise.all([page.waitForEvent("download"), p.getByRole("link", { name: "Descargar" }).click()]);
  expect(descarga.suggestedFilename()).toMatch(/^markana_\d{8}_\d{4}_tiktok\.png$/);
});

test("CA3 y CA4: Ya lo publiqué pide https:// y luego la pasa a publicada", async ({ page }) => {
  await page.goto(`/markana/publicar?pieza=${tiktok}`);
  const p = page.locator(`[data-id="${tiktok}"]`);
  await expect(p).toHaveClass(/border-acento/);
  await p.getByRole("button", { name: "Ya lo publiqué" }).click();
  const campo = p.getByLabel("Enlace de la publicación (opcional)");
  // El navegador acepta http:// en un campo url: lo rechaza la API.
  await campo.fill("http://www.tiktok.com/@markana_cafe/video/1");
  await p.getByRole("button", { name: "Marcar como publicada" }).click();
  await expect(p.getByRole("alert")).toContainText("https://");
  await campo.fill("https://www.tiktok.com/@markana_cafe/video/1");
  await p.getByRole("button", { name: "Marcar como publicada" }).click();
  await expect(page.locator(`[data-id="${tiktok}"]`)).toHaveCount(0);
  await expect(page.getByTestId("paquete")).toHaveCount(1);
  const fila = await conAdmin(async (c) => (await c.query("select estado, enlace from piezas where id = $1", [tiktok])).rows[0]);
  expect(fila).toEqual({ estado: "publicada", enlace: "https://www.tiktok.com/@markana_cafe/video/1" });
});

test("sin paquetes lo dice, y la pieza manual enlaza a Publicar", async ({ page }) => {
  await page.goto(`/markana/pieza/${tiktok}`);
  await page.getByTestId("ir-a-publicar").click();
  await expect(page).toHaveURL(new RegExp(`/markana/publicar\\?pieza=${tiktok}$`));
  await conAdmin((c) => c.query(`update piezas set estado = 'publicada' where estado = 'aprobada'`));
  await page.goto("/markana/publicar");
  await expect(page.getByTestId("sin-paquetes")).toBeVisible();
});
