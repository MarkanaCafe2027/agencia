// C2c en pantalla, a 1440 y 390 px: Ajustes › Agentes y modelos (HU-28), Registro con CSV (HU-33)
// y la campana de avisos (HU-26).

import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { conAdmin, limpiar } from "./datos";

test.describe.configure({ mode: "serial" });

let copiaConfig: Record<string, unknown>[] = [];

test.beforeAll(async () => {
  copiaConfig = await conAdmin(async (c) => (await c.query("select * from agente_config")).rows);
});

async function restaurarConfig() {
  await conAdmin(async (c) => {
    for (const x of copiaConfig) {
      await c.query(
        `update agente_config set modelo_id = $2, modelo_respaldo_id = $3, temperatura = $4, max_tokens_salida = $5, skill_version_id = $6
          where agente_id = $1`,
        [x.agente_id, x.modelo_id, x.modelo_respaldo_id, x.temperatura, x.max_tokens_salida, x.skill_version_id],
      );
    }
    await c.query("delete from skill_versiones where version > 900");
    await c.query("update modelos_ia set activo = true where model_id = 'minimax-m3'");
  });
}

// Se restaura antes y después de cada prueba: si una falla, la siguiente (o el siguiente ancho) parte igual.
test.beforeEach(async () => {
  await limpiar();
  await restaurarConfig();
});
test.afterEach(restaurarConfig);

async function configCopywriter() {
  return conAdmin(async (c) => (await c.query("select * from v_config_agentes where agente = 'copywriter'")).rows[0]);
}

test.describe("HU-28 · Ajustes › Agentes y modelos", () => {
  test("muestra los 10 agentes y guarda modelo, temperatura y tokens", async ({ page }) => {
    await page.goto("/markana/ajustes");
    const filas = page.locator('[data-testid^="agente-"]');
    await expect(filas).toHaveCount(10);
    const copy = page.getByTestId("agente-copywriter");
    await expect(copy.getByRole("button", { name: "Guardar" })).toBeDisabled();

    await copy.getByLabel("Modelo principal de Copywriter").selectOption("kimi-k3");
    await copy.getByLabel("Temperatura de Copywriter").fill("1.3");
    await expect(copy.locator("output")).toHaveText("1.3");
    await copy.getByLabel("Máximo de tokens de salida de Copywriter").fill("3000");
    await copy.getByRole("button", { name: "Guardar" }).click();
    await expect(copy.getByRole("status").filter({ hasText: "Guardado" })).toBeVisible();
    await expect(copy.getByRole("button", { name: "Guardar" })).toBeDisabled();

    const cfg = await configCopywriter();
    expect(cfg.modelo).toBe("kimi-k3");
    expect(Number(cfg.temperatura)).toBe(1.3);
    expect(cfg.max_tokens_salida).toBe(3000);
  });

  test("CA2 y CA3: el modelo inactivo no aparece; respaldo igual al principal muestra el error", async ({ page }) => {
    await conAdmin((c) => c.query("update modelos_ia set activo = false where model_id = 'minimax-m3'"));
    try {
      await page.goto("/markana/ajustes");
      const copy = page.getByTestId("agente-copywriter");
      await expect(copy.getByLabel("Modelo principal de Copywriter").locator("option")).toHaveCount(9);
      await expect(copy.getByLabel("Modelo principal de Copywriter").locator('option[value="minimax-m3"]')).toHaveCount(0);

      // El respaldo actual del Copywriter es qwen4-max: elegirlo como principal choca.
      await copy.getByLabel("Modelo principal de Copywriter").selectOption("qwen4-max");
      await copy.getByRole("button", { name: "Guardar" }).click();
      await expect(copy.getByRole("alert")).toHaveText("El respaldo tiene que ser un modelo distinto del principal.");
      expect((await configCopywriter()).modelo).toBe("claude-haiku-5.5");
    } finally {
      await conAdmin((c) => c.query("update modelos_ia set activo = true where model_id = 'minimax-m3'"));
    }
  });

  test("Ver skill muestra el texto del skill en solo lectura", async ({ page }) => {
    await conAdmin((c) =>
      c.query(
        `insert into skill_versiones (agente_id, version, contenido)
         select id, 901, E'# Copywriter\\nHablamos de tú. Frases cortas.' from agentes where clave = 'copywriter'`,
      ),
    );
    await page.goto("/markana/ajustes");
    const copy = page.getByTestId("agente-copywriter");
    await expect(copy.getByLabel("Versión del skill de Copywriter").locator("option")).toHaveCount(2);
    await copy.getByRole("button", { name: "Ver skill" }).click();
    const dialogo = page.getByRole("dialog", { name: "Skill de Copywriter" });
    await expect(dialogo.getByRole("heading")).toHaveText(/Skill de Copywriter · v901/i);
    await expect(dialogo.getByTestId("texto-skill")).toHaveText("# Copywriter\nHablamos de tú. Frases cortas.");
    await dialogo.getByRole("button", { name: "Cerrar" }).click();
    await expect(dialogo).toBeHidden();
  });

  test("con la consultora apagada, Ajustes funciona y no hay campana", async ({ page }) => {
    await page.goto("/consultora/ajustes");
    await expect(page.locator('[data-testid^="agente-"]')).toHaveCount(10);
    await expect(page.getByTestId("campana")).toHaveCount(0);
  });
});

async function sembrarRegistro() {
  return conAdmin(async (c) => {
    const ok = (await c.query(
      `insert into ejecuciones (tipo, estado, iniciada_en, terminada_en)
       values ('plan_semanal', 'ok', now() - interval '2 hours', now() - interval '2 hours' + interval '80 seconds') returning id`,
    )).rows[0].id;
    const mala = (await c.query(
      `insert into ejecuciones (tipo, estado, iniciada_en, terminada_en)
       values ('plan_semanal', 'error', now() - interval '1 hour', now() - interval '1 hour' + interval '30 seconds') returning id`,
    )).rows[0].id;
    const pasos: [string, string, number, string, string | null][] = [
      [ok, "director", 0.0021, "ok", null],
      [ok, "copywriter", 0.0034, "ok", null],
      [mala, "director", 0.0011, "ok", null],
      [mala, "investigador", 0.0009, "error", "El modelo no respondió a tiempo."],
    ];
    let i = 0;
    for (const [e, agente, costo, estado, error] of pasos) {
      await c.query(
        `insert into pasos_ejecucion (ejecucion_id, agente_id, modelo_id, estado, costo_usd, tokens_entrada, tokens_salida, duracion_ms,
                                      entrada, salida, error, creado_en)
         select $1, a.id, m.id, $3, $4, 900, 250, 3100, 'Entrada del paso', 'Salida del paso', $5, now() - interval '3 hours' + make_interval(secs => $6)
           from agentes a, modelos_ia m where a.clave = $2 and m.model_id = 'glm-5.3'`,
        [e, agente, estado, costo, error, i++],
      );
    }
    return { ok, mala };
  });
}

test.describe("HU-33 · Registro", () => {
  test("lista, filtro por estado y pasos en orden con su total", async ({ page }) => {
    const { ok, mala } = await sembrarRegistro();
    await page.goto("/markana/registro");
    await expect(page.getByTestId("lista-ejecuciones").getByRole("link")).toHaveCount(2);
    await expect(page.getByTestId("totales-mes")).toContainText("Modelos este mes");

    // CA2: solo las que tienen error.
    await page.getByLabel("Estado").selectOption("error");
    await page.getByRole("button", { name: "Filtrar" }).click();
    await expect(page).toHaveURL(/estado=error/);
    const lista = page.getByTestId("lista-ejecuciones").getByRole("link");
    await expect(lista).toHaveCount(1);
    await expect(lista.first()).toHaveAttribute("data-estado", "error");

    // CA1: al abrirla, sus pasos en orden y el total.
    await lista.first().click();
    await expect(page).toHaveURL(new RegExp(`ejecucion=${mala}`));
    const pasos = page.getByTestId("pasos").locator("li");
    await expect(pasos).toHaveCount(2);
    await expect(pasos.nth(0)).toContainText("1. Director");
    await expect(pasos.nth(1)).toContainText("2. Investigador");
    await expect(pasos.nth(1)).toContainText("Error: El modelo no respondió a tiempo.");
    await expect(page.getByTestId("total-ejecucion")).toContainText("US$0.0020");
    await expect(pasos.nth(0).getByText("Salida del paso")).toBeHidden();
    await pasos.nth(0).getByText("Salida", { exact: true }).click();
    await expect(pasos.nth(0).getByText("Salida del paso")).toBeVisible();

    await page.goto(`/markana/registro?ejecucion=${ok}`);
    await expect(page.getByTestId("pasos").locator("li")).toHaveCount(2);
  });

  test("CA3: Exportar CSV baja una fila por paso con los filtros aplicados", async ({ page }) => {
    await sembrarRegistro();
    await page.goto("/markana/registro?estado=error");
    const [descarga] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Exportar CSV" }).click()]);
    expect(descarga.suggestedFilename()).toMatch(/^registro-markana-\d{4}-\d{2}-\d{2}\.csv$/);
    const texto = (await readFile((await descarga.path())!, "utf8")).replace(/^﻿/, "");
    const lineas = texto.trimEnd().split("\r\n");
    expect(lineas).toHaveLength(3);
    expect(lineas[0]).toContain("ejecucion_id,tipo,estado_ejecucion");
    expect(lineas[2]).toContain("investigador");
  });
});

test.describe("HU-26 · Campana de avisos", () => {
  test("CA2 y CA3: muestra 3, al abrir uno baja a 2 y un aviso nuevo llega sin recargar", async ({ page }) => {
    await conAdmin((c) =>
      c.query(
        `insert into avisos (tipo, mensaje, enlace, creado_en) values
           ('error', 'Markana: el plan semanal falló.', '/registro', now() - interval '3 minutes'),
           ('paquete_hora', 'Markana: hora de publicar en TikTok', '/publicar', now() - interval '2 minutes'),
           ('plan_listo', 'Markana: tu plan de la semana está listo, 9 piezas por revisar', '/semana', now() - interval '1 minute')`,
      ),
    );
    await page.goto("/markana/inicio");
    const campana = page.getByTestId("campana");
    await expect(campana.getByTestId("campana-cuenta")).toHaveText("3");

    await campana.getByRole("button", { name: "Avisos: 3 sin leer" }).click();
    await campana.getByRole("button", { name: /tu plan de la semana está listo/ }).click();
    await expect(page).toHaveURL(/\/markana\/semana$/);
    await expect(campana.getByTestId("campana-cuenta")).toHaveText("2");

    await conAdmin((c) =>
      c.query(`insert into avisos (tipo, mensaje, enlace) values ('alternativas_listas', 'Markana: llegaron 2 alternativas', '/semana')`),
    );
    await expect(campana.getByTestId("campana-cuenta")).toHaveText("3", { timeout: 5000 });
    expect(await conAdmin(async (c) => (await c.query("select count(*)::int as n from avisos where leido")).rows[0].n)).toBe(1);
  });
});
