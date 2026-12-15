// F3a en pantalla, a 1440 y 390 px (HU-07): etiquetas de combinación y red, bloque «Por qué»
// con el contexto, pestañas de redes extra y aviso de formato al pasar una imagen a TikTok.

import { expect, test } from "@playwright/test";
import { sumarDias } from "../lib/hora";
import { conAdmin, enLima, insertarPieza, limpiar, lunesSiguiente, TEXTO_OK } from "./datos";

test.describe.configure({ mode: "serial" });

const LUNES = lunesSiguiente();
let id: string;

test.beforeEach(async () => {
  const ig = await limpiar();
  id = await insertarPieza(ig, "borrador", enLima(sumarDias(LUNES, 2), "12:30"), TEXTO_OK);
  await conAdmin(async (c) => {
    await c.query(`insert into cuentas_sociales (red, handle, publica_auto) values ('tiktok', '@markana_cafe', true)`);
    await c.query(
      `update piezas set combinacion = 'texto_imagen', formato = 'imagen', objetivo = 'reservas',
              motivo = 'Una imagen clara para familias que celebran en casa.',
              contexto = '{"tipo":"fecha","referencia":"Navidad","distritos":["Miraflores"]}',
              redes_extra = '[{"red":"facebook","formato":"imagen","texto":"Tu reunión en casa, con café al momento."}]'
        where id = $1`,
      [id],
    );
  });
});

test("HU-07: el detalle muestra combinación, red, por qué y una pestaña por red", async ({ page }) => {
  await page.goto(`/markana/pieza/${id}`);
  const detalle = page.getByTestId("detalle-pieza");
  await expect(detalle.getByTestId("etiqueta-combinacion")).toHaveText("Texto e imagen");
  await expect(detalle.getByTestId("etiqueta-red")).toHaveText("Instagram");

  const porQue = detalle.getByTestId("por-que");
  await expect(porQue).toContainText("Una imagen clara para familias que celebran en casa.");
  await expect(porQue.getByTestId("etiqueta-contexto")).toHaveText("Fecha: Navidad");
  await expect(porQue).toContainText("Miraflores");
  await expect(porQue).toContainText("Objetivo: Reservas");

  const pestanas = detalle.getByRole("tablist", { name: "Texto por red" });
  await expect(pestanas.getByRole("tab")).toHaveText(["Instagram (principal)", "Facebook"]);
  await expect(detalle.getByTestId("texto-pieza")).toContainText("Un buen café donde estés.");
  await pestanas.getByRole("tab", { name: "Facebook" }).click();
  await expect(detalle.getByTestId("texto-red-extra")).toHaveText("Tu reunión en casa, con café al momento.");
  await expect(pestanas.getByRole("tab", { name: "Facebook" })).toHaveAttribute("aria-selected", "true");
  await expect(detalle.getByTestId("aviso-formato")).toHaveCount(0);
});

test("HU-07 CA5: pasar la imagen a TikTok avisa del formato y guarda la red nueva", async ({ page }) => {
  await page.goto(`/markana/pieza/${id}`);
  const detalle = page.getByTestId("detalle-pieza");
  await detalle.getByRole("button", { name: "Editar" }).click();
  const editor = detalle.getByTestId("editor-pieza");
  await editor.getByLabel("Red").selectOption("tiktok");
  await expect(editor.getByTestId("aviso-formato-editor")).toContainText("TikTok pide un medio vertical 9:16 y esta pieza es imagen 4:5");
  await editor.getByRole("button", { name: "Guardar" }).click();

  await expect(detalle.getByTestId("etiqueta-red")).toHaveText("TikTok");
  await expect(detalle.getByTestId("aviso-formato")).toContainText("pide alternativas");
  await expect(detalle.getByTestId("cuenta-destino")).toContainText("TikTok");
});
