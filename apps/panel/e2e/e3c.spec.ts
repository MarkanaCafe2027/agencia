// E3c en pantalla, a 1440 y 390 px: elegir las redes del plan semanal, con sugerencia (D139).

import { expect, test } from "@playwright/test";
import { conAdmin, limpiar } from "./datos";

test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await limpiar();
  // LinkedIn con una pieza aprobada hace 5 días: no le toca esta semana.
  await conAdmin(async (c) => {
    const { rows } = await c.query(`insert into cuentas_sociales (red, handle, publica_auto) values ('linkedin', 'Markana Café', false) returning id`);
    await c.query(
      `insert into piezas (cuenta_social_id, formato, estado, programada_para, texto) values ($1, 'post', 'aprobada', now() - interval '5 days', 'Arma tu evento.')`,
      [rows[0].id],
    );
  });
});

test("Generar plan: las redes sugeridas vienen marcadas con su motivo y se puede elegir otra combinación", async ({ page }) => {
  await page.goto("/markana/semana");
  await page.getByTestId("generar-plan").first().getByRole("button", { name: "Generar plan ahora" }).click();
  const dialogo = page.getByRole("dialog");
  const redes = dialogo.getByTestId("redes-plan");
  await expect(dialogo.getByRole("group", { name: "¿Para qué redes?" })).toBeVisible();

  const ig = redes.getByRole("checkbox", { name: /^Instagram/ });
  const fb = redes.getByRole("checkbox", { name: /^Facebook/ });
  const li = redes.getByRole("checkbox", { name: /^LinkedIn/ });
  await expect(ig).toBeChecked();
  await expect(fb).toBeChecked();
  await expect(li).not.toBeChecked();
  await expect(redes.getByRole("listitem").filter({ hasText: /^Instagram/ })).toContainText("Todavía no hay métricas: empezamos por Instagram y Facebook.");
  await expect(redes.getByRole("listitem").filter({ hasText: /^LinkedIn/ })).toContainText("Va a mano: la última fue hace 5 días; vuelve a tocar en 9 días.");
  await expect(redes.getByText("Sugerida")).toHaveCount(2);

  // Sin ninguna marcada no se puede generar.
  await ig.uncheck();
  await fb.uncheck();
  await expect(dialogo.getByText("Elige al menos una red.")).toBeVisible();
  await expect(dialogo.getByRole("button", { name: "Generar" })).toBeDisabled();

  // Solo Instagram y LinkedIn, aunque LinkedIn no era sugerida.
  await li.check();
  await ig.check();
  await dialogo.getByRole("button", { name: "Generar" }).click();
  await expect(page.getByTestId("generar-plan").first().getByRole("button", { name: "Generando…" })).toBeDisabled();

  const ejecucion = await conAdmin(async (c) => (await c.query(`select id, redes from ejecuciones where tipo = 'plan_semanal'`)).rows[0]);
  expect(ejecucion.redes).toEqual(["instagram", "linkedin"]);

  // Las redes quedan en el registro de la ejecución.
  await page.goto(`/markana/registro?ejecucion=${ejecucion.id}`);
  await expect(page.getByTestId("redes-ejecucion")).toHaveText("Redes: Instagram, LinkedIn");
});
