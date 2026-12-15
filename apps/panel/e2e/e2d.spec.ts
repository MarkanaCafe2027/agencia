// E2d en pantalla, a 1440 y 390 px: Biblioteca (HU-22), Subir foto (HU-20) y Usar tal cual (HU-21).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { conAdmin, limpiar } from "./datos";
import { IMAGEN_PRUEBA } from "./preparar";

test.describe.configure({ mode: "serial" });

const HEIC = readFileSync(join(import.meta.dirname, "..", "test", "fixtures", "foto.heic"));

test.beforeEach(async () => {
  await limpiar();
  await conAdmin(async (c) => {
    await c.query("delete from medios_generados");
    await c.query("delete from referencias_marca");
    await c.query(
      `insert into referencias_marca (nombre, categoria, origen, archivo) values ('vaso de papel 8-12 oz', 'producto', 'libro_marca', $1)`,
      [IMAGEN_PRUEBA],
    );
  });
});

test("Libro de marca: cuadrícula con miniatura, detalle y archivar sin borrar", async ({ page }) => {
  await page.goto("/markana/biblioteca");
  await expect(page.getByRole("heading", { name: "Biblioteca", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Libro de marca" })).toHaveAttribute("aria-current", "page");
  const tarjeta = page.getByTestId("cuadricula").getByRole("link", { name: /vaso de papel/ });
  await expect(tarjeta).toBeVisible();
  // La miniatura se hace al vuelo y carga.
  await expect.poll(() => tarjeta.locator("img").evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);

  await tarjeta.click();
  const abierto = page.getByTestId("elemento-abierto");
  await expect(abierto.getByRole("heading", { name: "vaso de papel 8-12 oz" })).toBeVisible();
  await expect(abierto.getByText("Libro de marca", { exact: true })).toBeVisible();
  await expect(abierto.getByText("Ninguna todavía.")).toBeVisible();

  await abierto.getByRole("button", { name: "Archivar" }).click();
  await expect(abierto.getByRole("status")).toContainText("Archivada: los agentes ya no la reciben");
  await expect(abierto.getByRole("button", { name: "Desarchivar" })).toBeVisible();
  await expect(abierto.getByRole("button", { name: "Usar en una pieza nueva" })).toHaveCount(0);
  const fila = await conAdmin(async (c) => (await c.query("select activa, archivo from referencias_marca")).rows[0]);
  expect(fila).toEqual({ activa: false, archivo: IMAGEN_PRUEBA });
  await abierto.getByRole("button", { name: "Desarchivar" }).click();
  await expect(abierto.getByRole("button", { name: "Archivar" })).toBeVisible();
});

test("Subir foto: rechaza PDF y más de 20 MB antes de subir; una HEIC queda en Mis fotos como JPG", async ({ page }) => {
  await page.goto("/markana/biblioteca");
  await page.getByRole("button", { name: "Subir foto" }).click();
  const formulario = page.getByTestId("subir-foto");
  await expect(formulario.getByText("No subas fotos con caras reconocibles.")).toBeVisible();
  const archivo = formulario.getByTestId("archivo-foto");

  await archivo.setInputFiles({ name: "menu.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7") });
  await expect(formulario.getByRole("alert")).toHaveText("Solo imágenes JPG, PNG, HEIC o WEBP");
  await archivo.setInputFiles({ name: "grande.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(21 * 1024 * 1024) });
  await expect(formulario.getByRole("alert")).toHaveText("La foto pesa más de 20 MB, el máximo. Elige una más liviana.");
  await expect(formulario.getByRole("button", { name: "Guardar" })).toBeDisabled();

  await archivo.setInputFiles({ name: "vaso.heic", mimeType: "image/heic", buffer: HEIC });
  await expect(formulario.getByRole("alert")).toHaveCount(0);
  await expect(formulario.getByRole("radio", { name: /Generar a partir de la foto/ })).toBeChecked();
  await formulario.getByLabel("Nota (opcional)").fill("nuevo vaso de temporada");
  await expect(formulario.getByText("23/200")).toBeVisible();
  await formulario.getByRole("button", { name: "Guardar" }).click();

  await expect(page.getByTestId("subida-lista")).toContainText("Foto guardada en Mis fotos");
  await expect(page.getByTestId("subida-lista")).toContainText("puede verse pixelada");
  await expect(page.getByRole("link", { name: "Mis fotos" })).toHaveAttribute("aria-current", "page");
  const abierto = page.getByTestId("elemento-abierto");
  await expect(abierto.getByRole("heading", { name: "vaso" })).toBeVisible();
  await expect(abierto.getByText("nuevo vaso de temporada")).toBeVisible();
  await expect.poll(() => abierto.locator("img").evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1200);
  const fila = await conAdmin(async (c) => (await c.query("select categoria, origen, archivo, miniatura from referencias_marca where origen = 'subida'")).rows[0]);
  expect(fila).toMatchObject({ categoria: "foto", origen: "subida" });
  expect(fila.archivo).toMatch(/^subidas\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.jpg$/);
  expect(fila.miniatura).toMatch(/_400\.jpg$/);
});

test("Usar tal cual: pregunta para cuándo y en qué red, y la agencia arma la pieza", async ({ page }) => {
  const jpg = await sharp({ create: { width: 1080, height: 1350, channels: 3, background: "#ffffff" } }).jpeg().toBuffer();
  await page.goto("/markana/biblioteca");
  await page.getByRole("button", { name: "Subir foto" }).click();
  const formulario = page.getByTestId("subir-foto");
  await formulario.getByTestId("archivo-foto").setInputFiles({ name: "frappe.jpg", mimeType: "image/jpeg", buffer: jpg });
  await expect(formulario.getByRole("img", { name: "Vista previa de la foto" })).toBeVisible();
  await formulario.getByRole("radio", { name: /Usar tal cual/ }).check();
  await expect(formulario.getByLabel("¿Para cuándo?")).toHaveValue(/T08:00$/);
  const red = formulario.getByLabel("¿En qué red?");
  await expect(red.locator("option")).toHaveText(["Que la agencia decida", "Facebook", "Instagram"]);
  await red.selectOption("instagram");
  await formulario.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("subida-lista")).toContainText("La agencia está armando la pieza");
  await expect(page.getByTestId("subida-lista")).not.toContainText("pixelada");

  // Desde la Biblioteca, «Usar en una pieza nueva» abre el mismo formulario.
  const abierto = page.getByTestId("elemento-abierto");
  await abierto.getByRole("button", { name: "Usar en una pieza nueva" }).click();
  await expect(abierto.getByLabel("¿En qué red?")).toHaveValue("");
  await abierto.getByRole("button", { name: "Crear la pieza" }).click();
  await expect(abierto.getByRole("status")).toContainText("Pedido enviado");
});

test("Generado + video: solo videos generados, con proveedor y costo", async ({ page }) => {
  await conAdmin(async (c) => {
    const { rows } = await c.query(
      `insert into piezas (cuenta_social_id, formato, idea, programada_para)
       select id, 'reel', 'Frappés en el cumpleaños', now() + interval '1 day' from cuentas_sociales where red = 'instagram' returning id`,
    );
    await c.query(
      `insert into medios_generados (pieza_id, proveedor_id, tipo, prompt, archivo, estado, costo_usd, segundos)
       select $1, p.id, x.tipo, x.prompt, x.archivo, 'ok', x.costo, x.segundos
         from (values ('flux', 'imagen', 'Paper cup in a garden', $2::text, 0.014, null::int),
                      ('kling_video', 'video', 'Hands holding a frappé', 'piezas/2026/12/v.mp4', 1.12, 10)) x(clave, tipo, prompt, archivo, costo, segundos)
         join proveedores_medios p on p.clave = x.clave`,
      [rows[0].id, IMAGEN_PRUEBA],
    );
  });
  await page.goto("/markana/biblioteca?origen=generado");
  await expect(page.getByTestId("cuadricula").getByRole("listitem")).toHaveCount(2);
  await page.getByLabel("Tipo").selectOption("video");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/origen=generado&tipo=video/);
  const items = page.getByTestId("cuadricula").getByRole("listitem");
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText("Video · Kling video (FAL) · US$1.12");
  await items.first().getByRole("link").click();
  const abierto = page.getByTestId("elemento-abierto");
  await expect(abierto.getByTestId("reproductor")).toBeVisible();
  await expect(abierto.getByText("Kling video (FAL)")).toBeVisible();
  await expect(abierto.getByText("10 s")).toBeVisible();
  await expect(abierto.getByRole("link", { name: "Frappés en el cumpleaños" })).toBeVisible();
  await expect(abierto.getByRole("button", { name: "Archivar" })).toHaveCount(0);
});
