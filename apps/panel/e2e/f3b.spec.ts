// F3b en pantalla, a 1440 y 390 px: Ajustes › Público (HU-16), Calendario (HU-17) y Temas vetados
// (HU-19), y el aviso de distritos al generar el plan.

import { expect, test } from "@playwright/test";
import { fechaLima } from "../lib/hora";
import { conAdmin, limpiar } from "./datos";

test.describe.configure({ mode: "serial" });

const TEMAS_011 = [
  "política y elecciones",
  "tragedias, accidentes y fallecimientos",
  "religión, salvo saludos en feriados religiosos",
  "rivalidades entre clubes de fútbol",
  "competidores mencionados por nombre",
];

test.beforeEach(async () => {
  await limpiar();
  await conAdmin(async (c) => {
    await c.query(`delete from fechas_clave where tipo in ('local', 'marca')`);
    await c.query("delete from distritos_objetivo");
    await c.query("delete from temas_vetados where tema <> all($1)", [TEMAS_011]);
    await c.query("update temas_vetados set activo = true");
    await c.query("update temas_vetados set palabras = '{}' where tema = 'competidores mencionados por nombre'");
  });
});

test("HU-16: sin distritos avisa al generar el plan; agregar Miraflores con el buscador y prioridad 5", async ({ page }) => {
  await page.goto("/markana/semana");
  await page.getByTestId("generar-plan").first().getByRole("button", { name: "Generar plan ahora" }).click();
  await expect(page.getByTestId("aviso-distritos").first()).toContainText("Agrega al menos un distrito");

  await page.goto("/markana/ajustes#publico");
  const publico = page.getByTestId("ajustes-publico");
  await expect(publico.getByTestId("sin-distritos")).toBeVisible();
  const form = publico.getByTestId("agregar-distrito");
  await form.getByLabel("Distrito", { exact: true }).fill("mira");
  await form.getByRole("option", { name: /^Miraflores/ }).click();
  await expect(form.getByLabel("Latitud")).toHaveValue("-12.121");
  await expect(form.getByLabel("Longitud")).toHaveValue("-77.03");
  await form.getByRole("button", { name: "Prioridad 5 de 5" }).click();
  await form.getByRole("button", { name: "Agregar distrito" }).click();

  const fila = publico.locator('[data-testid="distrito"][data-nombre="Miraflores"]');
  await expect(fila).toBeVisible();
  await expect(fila.getByRole("button", { name: "Prioridad 5 de 5" })).toHaveAttribute("aria-pressed", "true");
  await expect(fila.getByLabel("Latitud de Miraflores")).toHaveValue("-12.121");
  await expect(publico.getByTestId("sin-distritos")).toHaveCount(0);

  await fila.getByLabel("Longitud de Miraflores").fill("-60");
  await fila.getByRole("button", { name: "Guardar" }).click();
  await expect(fila.getByRole("alert")).toContainText("Las coordenadas deben caer en el Perú");

  await page.goto("/markana/semana");
  await page.getByTestId("generar-plan").first().getByRole("button", { name: "Generar plan ahora" }).click();
  await expect(page.getByTestId("aviso-distritos")).toHaveCount(0);
});

test("HU-17: una fecha local pide distrito; Repetir cada año crea las dos; vista de mes y de lista", async ({ page }) => {
  await conAdmin((c) => c.query(`insert into distritos_objetivo (nombre, peso) values ('Barranco', 4)`));
  const mes = fechaLima(new Date()).slice(0, 7);
  await page.goto("/markana/ajustes#calendario");
  const cal = page.getByTestId("ajustes-calendario");
  const form = cal.getByTestId("form-fecha");

  await form.getByLabel("Fecha").fill(`${mes}-20`);
  await form.getByLabel("Nombre").fill("Feria de Barranco");
  await form.getByLabel("Tipo").selectOption("local");
  await form.getByRole("button", { name: "Agregar fecha" }).click();
  await expect(cal.getByRole("alert")).toHaveText("Una fecha local necesita su distrito.");

  await form.getByLabel(/^Distrito/).selectOption({ label: "Barranco" });
  await form.getByLabel(/Relevancia/).selectOption("5");
  await form.getByLabel(/Idea base/).fill("Café frío para la feria");
  await form.getByLabel(/Repetir cada año/).check();
  await form.getByRole("button", { name: "Agregar fecha" }).click();
  const siguiente = `${Number(mes.slice(0, 4)) + 1}${mes.slice(4)}-20`;
  await expect(cal.getByRole("status")).toHaveText(`«Feria de Barranco» agregada, también el ${siguiente}.`);

  await expect(cal.getByTestId("vista-mes").locator(`[data-dia="${mes}-20"]`)).toContainText("Feria de Barranco");
  await cal.getByRole("button", { name: "Lista", exact: true }).click();
  const item = cal.getByTestId("fecha-clave").filter({ hasText: "Feria de Barranco" });
  await expect(item).toContainText("Local");
  await expect(item).toContainText("Barranco");
  await expect(item).toContainText("Café frío para la feria");
  await expect(item.getByLabel("Relevancia 5 de 5")).toBeVisible();

  // Cambiar de mes carga sus fechas desde la API; al volver, la feria sigue ahí.
  const titulo = await cal.getByTestId("mes-calendario").textContent();
  await cal.getByRole("button", { name: "Mes siguiente" }).click();
  await expect(cal.getByTestId("mes-calendario")).not.toHaveText(titulo!);
  await expect(cal.getByTestId("fecha-clave").filter({ hasText: "Feria de Barranco" })).toHaveCount(0);
  await cal.getByRole("button", { name: "Mes anterior" }).click();
  await expect(cal.getByTestId("fecha-clave").filter({ hasText: "Feria de Barranco" })).toBeVisible();
});

test("HU-19: apagar un tema vetado, cambiar sus palabras y agregar uno nuevo", async ({ page }) => {
  await page.goto("/markana/ajustes#temas");
  const temas = page.getByTestId("ajustes-temas");
  await expect(temas.getByTestId("tema-vetado")).toHaveCount(5);
  const politica = temas.locator('[data-testid="tema-vetado"][data-tema="política y elecciones"]');
  await politica.getByRole("switch").click(); // guarda en la API y después cambia
  await expect(politica.getByRole("switch")).not.toBeChecked();
  await expect(politica).toContainText("Apagado");

  const competidores = temas.locator('[data-testid="tema-vetado"][data-tema="competidores mencionados por nombre"]');
  await expect(competidores).toContainText("Sin palabras clave");
  await competidores.getByLabel("Palabras clave de competidores mencionados por nombre").fill("Café Rival, Otro Cart");
  await competidores.getByRole("button", { name: "Guardar" }).click();
  await expect(competidores).not.toContainText("Sin palabras clave");

  const form = temas.getByTestId("agregar-tema");
  await form.getByLabel("Tema nuevo").fill("chistes de suegras");
  await form.getByLabel("Palabras clave").fill("suegra");
  await form.getByRole("button", { name: "Agregar tema" }).click();
  await expect(temas.locator('[data-testid="tema-vetado"][data-tema="chistes de suegras"]')).toBeVisible();

  const desdeBase = await conAdmin((c) => c.query("select tema, activo, palabras from temas_vetados where tema in ('política y elecciones', 'competidores mencionados por nombre') order by tema"));
  expect(desdeBase.rows).toEqual([
    { tema: "competidores mencionados por nombre", activo: true, palabras: ["Café Rival", "Otro Cart"] },
    { tema: "política y elecciones", activo: false, palabras: expect.arrayContaining(["candidato"]) },
  ]);
});
