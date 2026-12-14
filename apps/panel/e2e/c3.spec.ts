// C3 en pantalla, a 1440 y 390 px: Agencia de Marketing en vivo (HU-32).

import { expect, test, type Page } from "@playwright/test";
import { conAdmin, limpiar } from "./datos";

test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await limpiar();
});

async function ejecucion(estado: string, inicio = "now()"): Promise<string> {
  return conAdmin(async (c) => {
    const { rows } = await c.query(
      `insert into ejecuciones (tipo, estado, iniciada_en, terminada_en)
       values ('plan_semanal', $1, ${inicio}, case when $1 = 'en_curso' then null else ${inicio} + interval '30 seconds' end) returning id`,
      [estado],
    );
    return rows[0].id;
  });
}

/** Paso de un agente; `desde` y `hasta` en segundos desde el inicio de la ejecución. */
async function paso(ejecucionId: string, agente: string, estado: string, desde?: number, hasta?: number, error?: string): Promise<string> {
  return conAdmin(async (c) => {
    const horas =
      desde === undefined
        ? "clock_timestamp(), clock_timestamp()"
        : `e.iniciada_en + make_interval(secs => ${desde}), e.iniciada_en + make_interval(secs => ${hasta ?? desde})`;
    const { rows } = await c.query(
      `insert into pasos_ejecucion (ejecucion_id, agente_id, modelo_id, estado, error, salida, tokens_entrada, tokens_salida, costo_usd, duracion_ms,
                                    creado_en, actualizado_en)
       select e.id, a.id, m.id, $3, $4, 'Salida de prueba del agente.', 800, 200, 0.0015, 3000, ${horas}
         from ejecuciones e, agentes a, modelos_ia m where e.id = $1 and a.clave = $2 and m.model_id = 'glm-5.3' returning id`,
      [ejecucionId, agente, estado, error ?? null],
    );
    return rows[0].id;
  });
}

const agente = (page: Page, clave: string) => page.getByTestId("lista-agentes").getByTestId(`agente-${clave}`);

test("muestra los 10 agentes en la sala 3D y la ejecución en curso", async ({ page }) => {
  const e = await ejecucion("en_curso", "now() - interval '2 minutes'");
  await paso(e, "director", "ok", 0, 10);
  await page.goto("/markana/agencia");
  await expect(page.getByRole("link", { name: "Agencia" })).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(1);
  await expect(page.locator('[data-testid^="etiqueta-"]')).toHaveCount(10);
  await expect(page.getByTestId("lista-agentes").locator("li")).toHaveCount(10);
  await expect(page.getByTestId("barra-ejecucion")).toContainText("En curso: Plan semanal");
  await expect(page.getByTestId("tiempo")).toHaveText(/^2 min \d\d s$/);
  await expect(agente(page, "director")).toHaveAttribute("data-estado", "terminado");
  await expect(page.getByTestId("etiqueta-director")).toHaveAttribute("data-estado", "terminado");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("CA1 y CA2: un paso pensando anima al agente en menos de 2 s; uno con error lo pone en rojo y el panel muestra el error", async ({ page }) => {
  const e = await ejecucion("en_curso");
  await page.goto("/markana/agencia");
  await expect(agente(page, "copywriter")).toHaveAttribute("data-estado", "espera");
  await page.waitForTimeout(500); // que el canal en vivo esté abierto

  const id = await paso(e, "copywriter", "pensando");
  await expect(agente(page, "copywriter")).toHaveAttribute("data-estado", "pensando", { timeout: 2000 });
  await expect(page.getByTestId("etiqueta-copywriter")).toHaveAttribute("data-estado", "pensando", { timeout: 2000 });

  await conAdmin((c) => c.query(`update pasos_ejecucion set estado = 'error', error = 'El modelo no respondió a tiempo.' where id = $1`, [id]));
  await expect(agente(page, "copywriter")).toHaveAttribute("data-estado", "error", { timeout: 2000 });
  await agente(page, "copywriter").click();
  const panel = page.getByRole("complementary", { name: "Detalle del agente" });
  await expect(panel.getByRole("heading")).toHaveText(/Copywriter/i);
  await expect(panel).toContainText("Con error");
  await expect(panel.getByRole("note")).toHaveText("Error: El modelo no respondió a tiempo.");
  await expect(panel).toContainText("glm-5.3");
  await expect(panel).toContainText("800 de entrada · 200 de salida");
});

test("CA3: el canal se corta y reconecta solo, y la vista sigue al día", async ({ page }) => {
  const e = await ejecucion("en_curso");
  let conexiones = 0;
  page.on("request", (r) => r.url().endsWith("/api/markana/eventos") && conexiones++);
  await page.goto("/markana/agencia");
  await expect.poll(() => conexiones, { timeout: 15_000 }).toBeGreaterThanOrEqual(2); // el servidor corta cada 6 s
  await paso(e, "estratega", "pensando");
  await expect(agente(page, "estratega")).toHaveAttribute("data-estado", "pensando", { timeout: 4000 });
});

test("una ejecución nueva reemplaza a la anterior sin recargar", async ({ page }) => {
  const vieja = await ejecucion("ok", "now() - interval '1 hour'");
  await paso(vieja, "director", "ok", 0, 5);
  await page.goto("/markana/agencia");
  await expect(page.getByTestId("barra-ejecucion")).toContainText("Última ejecución");
  await page.waitForTimeout(500);
  const nueva = await ejecucion("en_curso");
  await paso(nueva, "investigador", "pensando");
  await expect(page.getByTestId("barra-ejecucion")).toContainText("En curso", { timeout: 3000 });
  await expect(agente(page, "investigador")).toHaveAttribute("data-estado", "pensando");
  await expect(agente(page, "director")).toHaveAttribute("data-estado", "espera");
});

test("CA4: sin WebGL, la misma información como lista de agentes", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...resto: unknown[]) {
      if (tipo.startsWith("webgl")) return null;
      return (original as (...a: unknown[]) => unknown).call(this, tipo, ...resto);
    } as typeof original;
  });
  const e = await ejecucion("en_curso");
  await paso(e, "director", "ok", 0, 5);
  await page.goto("/markana/agencia");
  await expect(page.getByTestId("sin-webgl")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByTestId("lista-agentes").locator("li")).toHaveCount(10);
  await expect(agente(page, "director")).toHaveAttribute("data-estado", "terminado");
  await paso(e, "analista", "pensando");
  await expect(agente(page, "analista")).toHaveAttribute("data-estado", "pensando", { timeout: 2000 });
});

test("repetición a 10x: los pasos se reproducen en orden y se vuelve a en vivo", async ({ page }) => {
  const pasada = await ejecucion("ok", "now() - interval '2 hours'");
  await paso(pasada, "director", "ok", 0, 6);
  await paso(pasada, "investigador", "ok", 8, 14);
  await paso(pasada, "copywriter", "error", 16, 22, "Se acabó el tiempo.");
  await page.goto("/markana/agencia");
  await expect(agente(page, "copywriter")).toHaveAttribute("data-estado", "error");

  await page.getByRole("button", { name: "Repetir a 10x" }).click();
  await expect(page.getByTestId("agencia")).toHaveAttribute("data-modo", "repitiendo");
  await expect(page.getByTestId("barra-ejecucion")).toContainText("Repetición");
  await expect(agente(page, "director")).toHaveAttribute("data-estado", /espera|pensando/);
  // 22 s de ejecución se ven en 2.2 s.
  await expect(agente(page, "investigador")).toHaveAttribute("data-estado", "pensando", { timeout: 2000 });
  await expect(agente(page, "copywriter")).toHaveAttribute("data-estado", "error", { timeout: 3000 });
  await expect(agente(page, "director")).toHaveAttribute("data-estado", "terminado");
  await expect(page.getByTestId("agencia")).toHaveAttribute("data-modo", "repetida");

  await page.getByRole("button", { name: "Volver a en vivo" }).click();
  await expect(page.getByTestId("agencia")).toHaveAttribute("data-modo", "vivo");
  await expect(page.getByRole("button", { name: "Repetir a 10x" })).toBeVisible();
});

test("la consultora apagada no abre la Agencia", async ({ page }) => {
  await page.goto("/consultora/agencia");
  await expect(page.getByText("está apagada")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
});
