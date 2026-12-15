// F4 en pantalla, a 1440 y 390 px: Semana › Tendencias (HU-18). El worker es el de mentira de
// e2e/preparar.ts (acepta POST /lanzar): aquí se mira lo que muestra y guarda el panel.

import { expect, test } from "@playwright/test";
import { fechaLima, lunesDe, sumarDias } from "../lib/hora";
import { conAdmin, limpiar } from "./datos";

test.describe.configure({ mode: "serial" });

const SEMANA = lunesDe(sumarDias(fechaLima(new Date()), 1));

test.beforeEach(async () => {
  await limpiar();
  await conAdmin(async (c) => {
    await c.query("truncate tendencias");
    // Otras pruebas apagan temas vetados; aquí «política y elecciones» tiene que estar activo.
    await c.query("update temas_vetados set activo = true");
  });
});

async function sembrar() {
  await conAdmin(async (c) => {
    const fuentes = [
      { fuente: "google_trends", estado: "ok", filas: 2 },
      { fuente: "tiktok", estado: "fallo", error: "Apify respondió 502. (2 intentos)" },
      { fuente: "noticias", estado: "ok", filas: 1 },
      { fuente: "clima", estado: "omitida", motivo: "Falta CLIMA_API_KEY en el entorno." },
    ];
    await c.query(`insert into ejecuciones (tipo, estado, terminada_en, fuentes) values ('tendencias', 'ok', now(), $1)`, [JSON.stringify(fuentes)]);
    await c.query(
      `insert into tendencias (semana, fuente, tema, detalle, enlace, relevancia, usar, motivo) values
         ($1, 'google_trends', 'Navidad en Lima', '50K+ búsquedas', 'https://trends.google.com/trending?geo=PE', 5, true, 'Todas las familias celebran.'),
         ($1, 'google_trends', 'Teletón 2026', null, null, 3, true, 'Une a la gente.'),
         ($1, 'noticias', 'Debate de candidatos a las elecciones', 'Andina', 'https://andina.pe/debate', 2, false, 'Toca un tema vetado: política y elecciones.')`,
      [SEMANA],
    );
  });
}

test("HU-18: lista por fuente con estado de cada fuente; apagar una y no poder encender un tema vetado", async ({ page }) => {
  await sembrar();
  await page.goto("/markana/semana");
  await page.getByRole("link", { name: "Tendencias", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tendencias" })).toBeVisible();

  const estado = page.getByTestId("estado-tendencias");
  await expect(estado.getByTestId("ultima-actualizacion")).toContainText("Última actualización");
  await expect(estado.locator('[data-fuente="tiktok"]')).toHaveText("TikTok: falló");
  await expect(estado.locator('[data-fuente="google_trends"]')).toHaveText("Google Trends: ok (2)");
  await expect(estado.locator('[data-fuente="clima"]')).toHaveText("Clima: sin clave");

  const grupos = page.getByTestId("grupo-fuente");
  await expect(grupos).toHaveCount(2);
  await expect(grupos.first().getByRole("heading")).toHaveText("Google Trends");
  const navidad = page.locator('[data-tema="Navidad en Lima"]');
  await expect(navidad.getByTestId("relevancia")).toHaveText("Relevancia 5 de 5");
  await expect(navidad.getByRole("link", { name: "Navidad en Lima" })).toHaveAttribute("href", /trends\.google\.com/);

  // CA4: apagar antes del lunes.
  const usar = navidad.getByRole("switch", { name: "Usar «Navidad en Lima»" });
  await expect(usar).toBeChecked();
  await usar.uncheck();
  await expect(navidad).toContainText("ajustada por ti");
  const fila = await conAdmin(async (c) => (await c.query(`select usar, ajustada from tendencias where tema = 'Navidad en Lima'`)).rows[0]);
  expect(fila).toEqual({ usar: false, ajustada: true });

  // CA3: el tema vetado no se enciende.
  const vetada = page.locator('[data-tema="Debate de candidatos a las elecciones"]');
  await expect(vetada).toContainText("Toca un tema vetado");
  await vetada.getByRole("switch").check();
  await expect(vetada.getByRole("alert")).toContainText("No se puede usar");
  await expect(vetada.getByRole("switch")).not.toBeChecked();
});

test("HU-18: sin tendencias lo dice; Actualizar ahora lanza la tarea y queda Actualizando…", async ({ page }) => {
  await page.goto("/markana/semana/tendencias");
  await expect(page.getByTestId("sin-tendencias")).toBeVisible();
  await expect(page.getByTestId("ultima-actualizacion")).toHaveText("Todavía no se han traído tendencias.");
  await page.getByRole("button", { name: "Actualizar ahora" }).click();
  await expect(page.getByRole("button", { name: "Actualizando…" })).toBeDisabled();
  const e = await conAdmin(async (c) => (await c.query(`select tipo, estado from ejecuciones`)).rows);
  expect(e).toEqual([{ tipo: "tendencias", estado: "en_curso" }]);
});
