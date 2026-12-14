// D2a en pantalla, a 1440 y 390 px: una pieza que el publicador dejó en error (HU-24).

import { expect, test } from "@playwright/test";
import { conAdmin, insertarPieza, limpiar, TEXTO_OK } from "./datos";

test.describe.configure({ mode: "serial" });

let id: string;
test.beforeEach(async () => {
  const ig = await limpiar();
  id = await insertarPieza(ig, "error", new Date(Date.now() - 3600_000), TEXTO_OK);
  await conAdmin((c) =>
    c.query(`update piezas set error = 'token vencido: Error validating access token: Session has expired.' where id = $1`, [id]),
  );
});

test("una pieza con error muestra el motivo y Reintentar la vuelve a aprobada", async ({ page }) => {
  await page.goto(`/markana/pieza/${id}`);
  const detalle = page.getByTestId("detalle-pieza");
  await expect(detalle.getByTestId("error-publicacion")).toContainText("token vencido");
  await expect(detalle.getByRole("button", { name: "Aprobar" })).toHaveCount(0);
  await detalle.getByRole("button", { name: "Reintentar" }).click();
  await expect(detalle).toHaveAttribute("data-estado", "aprobada");
  await expect(detalle.getByTestId("error-publicacion")).toHaveCount(0);
  await expect(detalle.getByTestId("historial")).toContainText("Reintentar publicación");
});

test("Pasar a paquete la deja para publicar a mano", async ({ page }) => {
  await page.goto(`/markana/pieza/${id}`);
  const detalle = page.getByTestId("detalle-pieza");
  await detalle.getByRole("button", { name: "Pasar a paquete" }).click();
  await expect(detalle).toHaveAttribute("data-estado", "aprobada");
  await expect(detalle).toContainText("publicación manual");
  await expect(detalle.getByRole("button", { name: "Pasar a paquete" })).toHaveCount(0);
  expect(await conAdmin(async (c) => (await c.query("select manual from piezas where id = $1", [id])).rows[0].manual)).toBe(true);
});

test("una pieza publicada enlaza a su publicación", async ({ page }) => {
  await conAdmin((c) =>
    c.query(`update piezas set estado = 'publicada', error = null, enlace = 'https://www.instagram.com/p/ABC123/' where id = $1`, [id]),
  );
  await page.goto(`/markana/pieza/${id}`);
  await expect(page.getByTestId("enlace-publicacion")).toHaveAttribute("href", "https://www.instagram.com/p/ABC123/");
});
