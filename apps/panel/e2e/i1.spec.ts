// I1 en pantalla, a 1440 y 390 px (HU-34, D150): con la consultora apagada, Ajustes › Marca guarda
// la ficha, el interruptor «Activar marca» solo muestra los 7 pasos y Redes lista las cuentas.

import { expect, test } from "@playwright/test";
import pg from "pg";

test.describe.configure({ mode: "serial" });

async function conConsultora<T>(trabajo: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({
    host: process.env.DB_HOST_PRUEBAS ?? "127.0.0.1",
    port: Number(process.env.DB_PORT_PRUEBAS ?? 5432),
    database: "consultora",
    user: "postgres",
    password: process.env.POSTGRES_PASSWORD,
  });
  await c.connect();
  try {
    return await trabajo(c);
  } finally {
    await c.end();
  }
}

test.beforeEach(async () => {
  await conConsultora(async (c) => {
    await c.query("update marca set propuesta = null, publico = null, tono = null");
    await c.query("delete from cuentas_sociales");
    await c.query(`insert into cuentas_sociales (red, handle, publica_auto) values ('linkedin', 'Consultora de TI', false)`);
  });
});

test("HU-34: la ficha de la consultora apagada se guarda en su base y Activar marca solo muestra los pasos", async ({ page }) => {
  await page.goto("/consultora/ajustes#marca");
  const marca = page.getByTestId("ajustes-marca");
  await expect(marca).toBeVisible();

  const interruptor = marca.getByRole("switch", { name: "Activar marca" });
  await expect(interruptor).not.toBeChecked();
  await interruptor.click();
  const pasos = marca.getByTestId("pasos-activar");
  await expect(pasos.locator("li")).toHaveCount(7);
  await expect(pasos).toContainText("MARCAS_ACTIVAS=markana,consultora");
  // No enciende nada.
  await expect(interruptor).not.toBeChecked();

  await marca.getByLabel("Cómo habla (tono)").fill("Experto y claro, sin tecnicismos de más.");
  await marca.getByRole("button", { name: "Guardar ficha" }).click();
  await expect(marca.getByRole("status")).toHaveText("Guardada.");
  expect(await conConsultora(async (c) => (await c.query("select tono, reglas from marca")).rows[0])).toEqual({
    tono: "Experto y claro, sin tecnicismos de más.",
    reglas: { activa: false },
  });

  // Fuera de Ajustes sigue apagada.
  await page.goto("/consultora/semana");
  await expect(page.getByTestId("marca-apagada")).toBeVisible();
});

test("HU-34: Redes lista las cuentas de la consultora; Markana aparece encendida", async ({ page }) => {
  await page.goto("/consultora/ajustes#redes");
  const red = page.getByTestId("ajustes-redes").locator('[data-testid="red"][data-red="linkedin"]');
  await expect(red).toContainText("Consultora de TI");
  await expect(red).toContainText("Paquete para publicar a mano");

  await page.goto("/markana/ajustes#marca");
  const interruptor = page.getByTestId("ajustes-marca").getByRole("switch", { name: "Activar marca" });
  await expect(interruptor).toBeChecked();
  await expect(interruptor).toBeDisabled();
});
