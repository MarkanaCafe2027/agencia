// F3c en pantalla, a 1440 y 390 px: Pedir alternativas (HU-12) y la vista comparativa para elegir
// (HU-13). El worker es el de mentira de e2e/preparar.ts: las alternativas se insertan a mano.

import { expect, test } from "@playwright/test";
import { conAdmin, enLima, limpiar, lunesSiguiente } from "./datos";

test.describe.configure({ mode: "serial" });

const LUNES = lunesSiguiente();
const TEXTO = "Tu reunión de fin de año merece un buen café. Reserva tu fecha.\n\n#MarkanaCafe";
let cuenta: string;

test.beforeEach(async () => {
  cuenta = await limpiar();
  await conAdmin((c) => c.query("update medios_config set limite_mensual_usd = 10"));
});

async function pieza(cambios: { texto?: string; version?: number; padre?: string; vigente?: boolean; cambio?: string; ejecucion?: string } = {}) {
  return conAdmin(async (c) => {
    const { rows } = await c.query(
      `insert into piezas (cuenta_social_id, formato, estado, programada_para, texto, combinacion, motivo, version, pieza_padre_id, vigente, cambio, ejecucion_id)
       values ($1, 'imagen', 'borrador', $2, $3, 'texto_imagen', 'Una sola idea que se entiende de un vistazo.', $4, $5, $6, $7, $8) returning id`,
      [cuenta, enLima(LUNES, "12:30"), cambios.texto ?? TEXTO, cambios.version ?? 1, cambios.padre ?? null, cambios.vigente ?? true, cambios.cambio ?? null, cambios.ejecucion ?? null],
    );
    return rows[0].id as string;
  });
}

/** Una ronda ya procesada por el worker: feedback y dos alternativas sin elegir. */
async function ronda(original: string, texto: string, n = 2, numero = 1) {
  const e = await conAdmin(async (c) => {
    const { rows } = await c.query(`insert into ejecuciones (tipo, estado) values ('rehacer', 'ok') returning id`);
    await c.query(
      `insert into feedback (pieza_id, ejecucion_id, texto, cambiar, alternativas, ronda, estado) values ($1, $2, $3, '{texto}', $4, $5, 'listo')`,
      [original, rows[0].id, texto, n, numero],
    );
    return rows[0].id as string;
  });
  const ids: string[] = [];
  for (let i = 1; i <= n; i++) {
    ids.push(
      await pieza({
        texto: `Alternativa ${i}: café al momento para tu evento. Reserva tu fecha.`,
        version: 2,
        padre: original,
        vigente: false,
        cambio: `Más cercano, versión ${i}.`,
        ejecucion: e,
      }),
    );
  }
  return ids;
}

test("HU-12: el formulario muestra la ronda, las casillas que aplican y el costo; enviar deja la pieza rehaciendo", async ({ page }) => {
  const id = await pieza();
  await page.goto(`/markana/pieza/${id}`);
  await page.getByRole("button", { name: "Pedir alternativas" }).click();
  const dialogo = page.getByRole("dialog", { name: "Pedir alternativas" });
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByTestId("ronda")).toHaveText("Ronda 1 de 3");
  for (const c of ["Texto", "Imagen", "Formato", "Red", "Horario"]) await expect(dialogo.getByLabel(c, { exact: true })).toBeVisible();
  await expect(dialogo.getByLabel("Video", { exact: true })).toHaveCount(0);
  await expect(dialogo.getByLabel("Audio", { exact: true })).toHaveCount(0);

  // CA1: con menos de 10 caracteres, Enviar queda deshabilitado.
  const enviar = dialogo.getByRole("button", { name: "Enviar" });
  await dialogo.getByLabel("¿Qué no te gustó y qué esperas?").fill("corto");
  await expect(enviar).toBeDisabled();
  await dialogo.getByLabel("¿Qué no te gustó y qué esperas?").fill("Muy formal. Más cercano y más corto.");
  await dialogo.getByLabel("Texto", { exact: true }).check();
  await dialogo.getByLabel("3", { exact: true }).check();
  await expect(dialogo.getByTestId("costo-estimado")).toContainText("≈ US$");
  await expect(dialogo.getByTestId("costo-estimado")).toContainText("solo modelos");
  await expect(enviar).toBeEnabled();
  await enviar.click();
  await expect(dialogo.getByTestId("alternativas-pedidas")).toContainText("Estamos preparando tus alternativas");
  await dialogo.getByRole("button", { name: "Cerrar" }).click();
  await expect(page.getByTestId("estado-pieza")).toHaveText("Rehaciendo");
  await expect(page.getByRole("button", { name: "Pedir alternativas" })).toHaveCount(0);

  const fb = await conAdmin((c) => c.query("select texto, cambiar, alternativas, ronda from feedback"));
  expect(fb.rows).toEqual([{ texto: "Muy formal. Más cercano y más corto.", cambiar: ["texto"], alternativas: 3, ronda: 1 }]);
});

test("HU-12 CA5: después de 3 rondas, el formulario avisa y ofrece Editar a mano", async ({ page }) => {
  // Tres rondas ya pedidas sobre la cadena: la vigente es la versión 4.
  let actual = await pieza();
  for (let n = 1; n <= 3; n++) {
    const [alt] = await ronda(actual, `Ronda ${n}, más cercano.`, 1, n);
    await conAdmin((c) =>
      c.query(`update piezas set vigente = (id = $2), estado = case when id = $2 then 'borrador' else 'descartada' end where id in ($1, $2)`, [actual, alt]),
    );
    actual = alt;
  }
  await page.goto(`/markana/pieza/${actual}`);
  await page.getByRole("button", { name: "Pedir alternativas" }).click();
  const dialogo = page.getByRole("dialog", { name: "Pedir alternativas" });
  await expect(dialogo.getByTestId("max-rondas")).toContainText("Ya pediste 3 rondas. Edítala a mano o descártala");
  await dialogo.getByRole("button", { name: "Editar a mano" }).click();
  await expect(page.getByTestId("editor-pieza")).toBeVisible();
});

test("HU-13: comparar lado a lado, Usar esta y ver solo la vigente en Semana", async ({ page }, info) => {
  const original = await pieza();
  const [, a2] = await ronda(original, "Muy formal, más cercano.");
  await page.goto(`/markana/pieza/${original}`);
  await page.getByTestId("ver-alternativas").click();
  await expect(page).toHaveURL(new RegExp(`/markana/pieza/${original}/alternativas$`));

  const comparar = page.getByTestId("comparar-alternativas");
  await expect(comparar.getByTestId("comentario-ronda")).toContainText("«Muy formal, más cercano.»");
  await expect(comparar.getByTestId("version-original")).toContainText("Original");
  await expect(comparar.getByTestId("version-alternativa")).toHaveCount(2);
  await expect(comparar.getByTestId("que-cambio").nth(1)).toHaveText("Qué cambió: Más cercano, versión 2.");
  const fila = comparar.getByTestId("version-original").locator("..");
  const { ancho, visible } = await fila.evaluate((el) => ({ ancho: el.scrollWidth, visible: el.clientWidth }));
  // En la computadora van lado a lado; en el celular se deslizan.
  if (info.project.name === "celular-390") expect(ancho).toBeGreaterThan(visible);
  else expect(ancho).toBeLessThanOrEqual(visible);

  // Desde una alternativa sin elegir, el detalle lleva a la comparación.
  await page.goto(`/markana/pieza/${a2}`);
  await expect(page.getByTestId("alternativa-sin-elegir")).toBeVisible();
  await expect(page.getByRole("button", { name: "Aprobar" })).toHaveCount(0);
  await page.getByRole("link", { name: "Compárala con la original y elige" }).click();

  await page.getByTestId("version-alternativa").nth(1).getByRole("button", { name: "Usar esta", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/markana/pieza/${a2}$`));
  await expect(page.getByTestId("estado-pieza")).toHaveText("Borrador");
  await expect(page.getByTestId("version-pieza")).toContainText("Versión 2. Qué cambió: Más cercano, versión 2.");

  await page.goto(`/markana/semana?semana=${LUNES}`);
  const tarjetas = page.getByTestId("tarjeta-pieza");
  await expect(tarjetas).toHaveCount(1);
  await expect(tarjetas.first()).toHaveAttribute("href", new RegExp(a2));

  // CA3: el historial con la ronda y su comentario.
  await page.goto(`/markana/pieza/${original}/alternativas`);
  await expect(page.getByTestId("sin-pendientes")).toBeVisible();
  await expect(page.getByTestId("ronda-historial")).toHaveCount(1);
  await expect(page.getByTestId("ronda-historial")).toContainText("«Muy formal, más cercano.»");
});

test("HU-13 CA2: Usar y aprobar deja la elegida aprobada", async ({ page }) => {
  const original = await pieza();
  const [a1] = await ronda(original, "Más corto, por favor.");
  await page.goto(`/markana/pieza/${original}/alternativas`);
  await page.getByTestId("version-alternativa").first().getByRole("button", { name: "Usar y aprobar" }).click();
  await expect(page).toHaveURL(new RegExp(`/markana/pieza/${a1}$`));
  await expect(page.getByTestId("estado-pieza")).toHaveText("Aprobada");
  const r = await conAdmin((c) => c.query("select estado from piezas where id = $1", [original]));
  expect(r.rows).toEqual([{ estado: "descartada" }]);
});
