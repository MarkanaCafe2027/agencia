// F3d en pantalla, a 1440 y 390 px: Comentar el plan (HU-14) desde la semana y Ajustes › Preferencias
// (HU-15). El worker es el de mentira de e2e/preparar.ts: aquí solo se mira lo que guarda el panel.

import { expect, test } from "@playwright/test";
import { conAdmin, enLima, limpiar, lunesSiguiente } from "./datos";

test.describe.configure({ mode: "serial" });

const LUNES = lunesSiguiente();
let cuenta: string;

test.beforeEach(async () => {
  cuenta = await limpiar();
  await conAdmin((c) => c.query("truncate preferencias_marca"));
});

/** Un plan con 3 borradores y una aprobada. Devuelve los ids de los borradores. */
async function unPlan() {
  return conAdmin(async (c) => {
    const { rows: e } = await c.query(`insert into ejecuciones (tipo, estado) values ('plan_semanal', 'ok') returning id`);
    const ids: string[] = [];
    for (const [i, estado] of ["borrador", "borrador", "borrador", "aprobada"].entries()) {
      const { rows } = await c.query(
        `insert into piezas (ejecucion_id, cuenta_social_id, formato, estado, programada_para, texto, idea, combinacion, motivo)
         values ($1, $2, 'imagen', $3, $4, $5, $6, 'texto_imagen', 'Una sola idea que se entiende de un vistazo.') returning id`,
        [e[0].id, cuenta, estado, enLima(LUNES, `1${i}:30`), `Pieza ${i + 1}: café al momento para tu evento. Reserva tu fecha.`, `Idea ${i + 1}`],
      );
      if (estado === "borrador") ids.push(rows[0].id);
    }
    return { plan: e[0].id as string, ids };
  });
}

test("HU-14: comentar el plan lista los borradores, deja excluir uno y los demás quedan rehaciéndose", async ({ page }) => {
  const { plan, ids } = await unPlan();
  await page.goto(`/markana/semana?semana=${LUNES}`);
  await page.getByRole("button", { name: "Comentar el plan" }).click();
  const dialogo = page.getByRole("dialog", { name: "Comentar el plan" });
  await expect(dialogo).toBeVisible();
  const lista = dialogo.getByTestId("piezas-a-rehacer");
  await expect(lista.getByRole("checkbox")).toHaveCount(3);
  await expect(lista).not.toContainText("Pieza 4");

  const enviar = dialogo.getByRole("button", { name: "Rehacer 3 piezas" });
  await dialogo.getByLabel("¿Qué cambiamos en toda la semana?").fill("corto");
  await expect(enviar).toBeDisabled();
  await dialogo.getByLabel("¿Qué cambiamos en toda la semana?").fill("Más videos y nada de carruseles.");
  await lista.getByRole("checkbox").nth(1).uncheck();
  const enviar2 = dialogo.getByRole("button", { name: "Rehacer 2 piezas" });
  await expect(enviar2).toBeEnabled();
  await enviar2.click();
  await expect(page.getByTestId("plan-comentado")).toContainText("Estamos rehaciendo 2 piezas");
  await expect(dialogo).toHaveCount(0);

  const filas = await conAdmin(async (c) => (await c.query(`select id, estado from piezas order by programada_para`)).rows);
  expect(filas.map((f) => f.estado)).toEqual(["rehaciendo", "borrador", "rehaciendo", "aprobada"]);
  const fb = await conAdmin(async (c) => (await c.query(`select pieza_id, ejecucion_id, excluir from feedback`)).rows);
  expect(fb).toEqual([{ pieza_id: null, ejecucion_id: plan, excluir: [ids[1]] }]);

  // Mientras se rehace, comentar de nuevo avisa.
  await page.getByRole("button", { name: "Comentar el plan" }).click();
  await dialogo.getByLabel("¿Qué cambiamos en toda la semana?").fill("Ahora todo en Facebook, por favor.");
  await dialogo.getByRole("button", { name: /^Rehacer/ }).click();
  await expect(dialogo.getByRole("alert")).toContainText("Ya se está rehaciendo este plan");
});

test("HU-14: sin plan en la semana no aparece Comentar el plan", async ({ page }) => {
  await page.goto(`/markana/semana?semana=${LUNES}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Comentar el plan" })).toHaveCount(0);
});

test("HU-15: activar una propuesta, ver sus comentarios, agregar, editar, desactivar y borrar", async ({ page }) => {
  await conAdmin(async (c) => {
    const ids: string[] = [];
    for (const t of ["Usa menos emojis en este texto.", "Le sobran emojis, quita algunos.", "Demasiados emojis otra vez."]) {
      ids.push((await c.query(`insert into feedback (texto, estado) values ($1, 'listo') returning id`, [t])).rows[0].id);
    }
    await c.query(`insert into preferencias_marca (regla, veces, feedback_ids) values ('Usar menos emojis', 3, $1)`, [ids]);
  });
  await page.goto("/markana/ajustes#preferencias");
  const seccion = page.getByTestId("ajustes-preferencias");
  await expect(seccion.getByTestId("activas")).toContainText("No hay preferencias activas.");
  const propuesta = seccion.getByTestId("propuestas").locator('[data-regla="Usar menos emojis"]');
  await expect(propuesta).toContainText("Pedido 3 veces");
  await propuesta.getByText("Comentarios de origen (3)").click();
  await expect(propuesta.getByTestId("comentarios-origen")).toContainText("«Le sobran emojis, quita algunos.» (sobre el plan)");

  // CA1: activar la pasa a Activas.
  await propuesta.getByRole("button", { name: "Activar" }).click();
  const activa = seccion.getByTestId("activas").locator('[data-regla="Usar menos emojis"]');
  await expect(activa).toBeVisible();
  await expect(seccion).toContainText("(1 de 20)");

  // Agregar a mano y editar el texto.
  const nueva = seccion.getByTestId("nueva-regla");
  await nueva.getByLabel("Nueva regla").fill("Nunca fondos oscuros");
  await nueva.getByRole("button", { name: "Agregar regla" }).click();
  await expect(seccion.getByRole("status")).toHaveText("Regla agregada y activa.");
  const manual = seccion.getByTestId("activas").locator('[data-regla="Nunca fondos oscuros"]');
  await expect(manual).toContainText("Regla tuya");
  await manual.getByRole("button", { name: "Editar texto" }).click();
  await manual.getByLabel("Texto de la regla").fill("Nunca fondos oscuros ni de noche");
  await manual.getByRole("button", { name: "Guardar" }).click();
  await expect(seccion.getByTestId("activas").locator('[data-regla="Nunca fondos oscuros ni de noche"]')).toBeVisible();

  // Repetida: error en pantalla.
  await nueva.getByLabel("Nueva regla").fill("usar menos emojis");
  await nueva.getByRole("button", { name: "Agregar regla" }).click();
  await expect(seccion.getByRole("alert")).toHaveText("Esa regla ya existe.");

  // CA3: desactivar la vuelve a Propuestas; borrar la quita.
  await activa.getByRole("button", { name: "Desactivar" }).click();
  await expect(seccion.getByTestId("propuestas").locator('[data-regla="Usar menos emojis"]')).toBeVisible();
  await seccion.locator('[data-regla="Nunca fondos oscuros ni de noche"]').getByRole("button", { name: "Borrar" }).click();
  await expect(seccion.locator('[data-regla="Nunca fondos oscuros ni de noche"]')).toHaveCount(0);
  const enBase = await conAdmin(async (c) => (await c.query(`select regla, activa from preferencias_marca`)).rows);
  expect(enBase).toEqual([{ regla: "Usar menos emojis", activa: false }]);
});
