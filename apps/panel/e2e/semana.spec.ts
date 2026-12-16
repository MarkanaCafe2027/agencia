// C2b en pantalla, a 1440 y 390 px: Semana (HU-06), Generar plan (HU-05), Aprobar (HU-08),
// Aprobar todo (HU-09), Editar (HU-10) y Descartar y recuperar (HU-11).

import { expect, test, type Page } from "@playwright/test";
import { sumarDias } from "../lib/hora";
import { conAdmin, enLima, insertarPieza, limpiar, lunesSiguiente, TEXTO_OK } from "./datos";

test.describe.configure({ mode: "serial" });

const LUNES = lunesSiguiente();
const URL_SEMANA = `/markana/semana?semana=${LUNES}`;
let ig: string;
let ids: Record<string, string>;

// 8 piezas en la semana siguiente; una con alerta de estilo ("descubre").
test.beforeEach(async () => {
  ig = await limpiar();
  ids = {};
  const piezas: [string, string, string, string, string?][] = [
    ["martes-tarde", "borrador", sumarDias(LUNES, 1), "18:00"],
    ["martes-manana", "borrador", sumarDias(LUNES, 1), "09:00"],
    ["miercoles-noche", "borrador", sumarDias(LUNES, 2), "23:30"],
    ["jueves", "aprobada", sumarDias(LUNES, 3), "10:00"],
    ["viernes", "borrador", sumarDias(LUNES, 4), "12:00"],
    ["sabado-alerta", "borrador", sumarDias(LUNES, 5), "11:00", "Descubre el café para tu evento."],
    ["sabado", "publicada", sumarDias(LUNES, 5), "16:00"],
    ["domingo", "borrador", sumarDias(LUNES, 6), "10:00"],
  ];
  for (const [nombre, estado, fecha, hora, texto] of piezas) {
    ids[nombre] = await insertarPieza(ig, estado, enLima(fecha, hora), texto ?? `${nombre}. ${TEXTO_OK}`);
  }
});

const dia = (page: Page, offset: number) => page.locator(`[data-testid="dia"][data-fecha="${sumarDias(LUNES, offset)}"]`);

async function abrirPieza(page: Page, nombre: string) {
  await page.goto(`${URL_SEMANA}&pieza=${ids[nombre]}`);
  await expect(page.getByTestId("detalle-pieza")).toBeVisible();
  return page.getByRole("complementary", { name: "Detalle de la pieza" });
}

test("HU-06 CA1 y CA3: cada pieza en su día, por hora; las 23:30 de Lima quedan en su día", async ({ page }) => {
  await page.goto(URL_SEMANA);
  await expect(page.getByTestId("tarjeta-pieza")).toHaveCount(8);
  await expect(dia(page, 1).getByTestId("hora")).toHaveText(["09:00", "18:00"]);
  await expect(dia(page, 2).getByTestId("hora")).toHaveText(["23:30"]);
  await expect(dia(page, 3).getByTestId("hora")).toHaveText(["10:00"]);
  await expect(dia(page, 5).getByTestId("alerta")).toHaveCount(1);
});

test("HU-06 CA2: el filtro de borradores queda en la URL y se mantiene al recargar", async ({ page }) => {
  await page.goto(URL_SEMANA);
  await page.getByLabel("Estado").selectOption("borrador");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/estado=borrador/);
  await expect(page.getByTestId("tarjeta-pieza")).toHaveCount(6);
  await page.reload();
  await expect(page.getByTestId("tarjeta-pieza")).toHaveCount(6);
  for (const t of await page.getByTestId("tarjeta-pieza").all()) await expect(t).toHaveAttribute("data-estado", "borrador");
});

test("HU-06 CA4: en el celular es una lista por día sin scroll horizontal; en la computadora, 7 columnas", async ({ page }) => {
  await page.goto(URL_SEMANA);
  const ancho = page.viewportSize()!.width;
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(sobra).toBeLessThanOrEqual(0);
  const columnas = await page.getByTestId("calendario").evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length);
  if (ancho < 768) {
    expect(columnas).toBe(1);
    await expect(dia(page, 0)).toBeHidden(); // el lunes no tiene piezas
  } else {
    expect(columnas).toBe(7);
    await expect(dia(page, 0)).toBeVisible();
  }
});

test("HU-06 CA5 y HU-05: una semana vacía ofrece Generar plan ahora, que pide confirmación y queda en Generando…", async ({ page }) => {
  await page.goto(`/markana/semana?semana=${sumarDias(LUNES, 70)}`);
  const vacia = page.getByTestId("semana-vacia");
  await expect(vacia).toBeVisible();
  await vacia.getByRole("button", { name: "Generar plan ahora" }).click();
  await expect(page.getByRole("dialog")).toContainText("Se generará un plan nuevo para los próximos 7 días. Las piezas en borrador que ya existan se mantienen");
  await page.getByRole("dialog").getByRole("button", { name: "Generar" }).click();
  await expect(vacia.getByRole("button", { name: "Generando…" })).toBeDisabled();
  await expect(vacia.getByRole("link", { name: "Ver a los agentes trabajando" })).toBeVisible();

  // HU-05 CA2: con una ejecución en curso el botón sigue deshabilitado al recargar.
  await page.reload();
  await expect(page.getByTestId("semana-vacia").getByRole("button", { name: "Generando…" })).toBeDisabled();
  // HU-05 CA3: los borradores siguen ahí.
  expect((await conAdmin((c) => c.query("select count(*)::int as n from piezas where estado = 'borrador'"))).rows[0].n).toBe(6);
});

test("D167: al generar el plan se escribe qué se espera, con su límite, y queda en la ejecución", async ({ page }) => {
  await page.goto(`/markana/semana?semana=${sumarDias(LUNES, 70)}`);
  const vacia = page.getByTestId("semana-vacia");
  await vacia.getByRole("button", { name: "Generar plan ahora" }).click();
  const dialogo = page.getByRole("dialog");
  const campo = dialogo.getByTestId("comentario-plan").locator("textarea");
  await expect(dialogo.getByTestId("comentario-plan")).toContainText("¿Qué esperas de este plan? (opcional)");

  // Más de 1000 caracteres: lo dice y no deja generar.
  await campo.fill("a".repeat(1001));
  await expect(dialogo.getByTestId("comentario-plan")).toContainText("Tienes 1001 caracteres: el máximo es 1,000.");
  await expect(dialogo.getByRole("button", { name: "Generar" })).toBeDisabled();

  await campo.fill("  Quiero mover los baby showers de enero y un post para empresas.  ");
  await expect(dialogo.getByTestId("comentario-plan")).toContainText("El Director lo tendrá en cuenta al armar el plan. 63 de 1,000.");
  // En el celular el campo entra en la pantalla, sin scroll horizontal.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await dialogo.getByRole("button", { name: "Generar" }).click();
  await expect(vacia.getByRole("button", { name: "Generando…" })).toBeDisabled();
  const { rows } = await conAdmin((c) => c.query("select comentario from ejecuciones where tipo = 'plan_semanal' order by iniciada_en desc limit 1"));
  expect(rows[0].comentario).toBe("Quiero mover los baby showers de enero y un post para empresas.");
});

test("HU-08 CA1 y CA4: aprobar desde el panel lateral y volver a borrador", async ({ page }) => {
  const lateral = await abrirPieza(page, "viernes");
  if (page.viewportSize()!.width < 768) {
    const caja = await lateral.boundingBox();
    expect(caja!.width).toBeGreaterThanOrEqual(page.viewportSize()!.width - 1); // pantalla completa
  }
  await expect(lateral.getByTestId("cuenta-destino")).toHaveText("Instagram · @markana_cafe");
  await lateral.getByRole("button", { name: "Aprobar" }).click();
  await expect(lateral.getByTestId("estado-pieza")).toHaveText("Aprobada");
  await expect(lateral.getByTestId("historial")).toContainText("Aprobada");
  await lateral.getByRole("button", { name: "Volver a borrador" }).click();
  await expect(lateral.getByTestId("estado-pieza")).toHaveText("Borrador");
});

test("HU-08 CA2: con la hora vencida, el panel pide una hora nueva antes de aprobar", async ({ page }) => {
  const vencida = await insertarPieza(ig, "borrador", new Date(Date.now() - 3600_000), TEXTO_OK);
  await page.goto(`/markana/pieza/${vencida}`);
  await page.getByRole("button", { name: "Aprobar" }).click();
  const pedir = page.getByTestId("pedir-hora");
  await expect(pedir).toBeVisible();
  await expect(page.getByTestId("estado-pieza")).toHaveText("Borrador");
  await pedir.getByRole("button", { name: "Aprobar con esta hora" }).click();
  await expect(page.getByTestId("estado-pieza")).toHaveText("Aprobada");
});

test("HU-10: el editor cuenta en vivo, rechaza 4 emojis y guarda un texto correcto", async ({ page }) => {
  const lateral = await abrirPieza(page, "viernes");
  await lateral.getByRole("button", { name: "Editar" }).click();
  const editor = lateral.getByTestId("editor-pieza");
  const texto = editor.getByLabel("Texto");
  await texto.fill("Café ☕ frío 🧊 rico 😋 ya 🎉");
  await expect(editor.getByTestId("contadores")).toContainText("Emojis 4/2");
  await expect(editor.getByTestId("fallos-estilo")).toContainText("Tiene 4 emojis; el máximo es 2");
  await editor.getByRole("button", { name: "Guardar" }).click();
  await expect(editor.getByRole("alert")).toContainText("Tiene 4 emojis; el máximo es 2");

  await texto.fill("Reserva tu fecha por WhatsApp.");
  await editor.getByLabel("Nuevo hashtag").fill("Lima");
  await editor.getByRole("button", { name: "Agregar" }).click();
  await editor.getByRole("button", { name: "Guardar" }).click();
  await expect(lateral.getByTestId("texto-pieza")).toHaveText(
    "Reserva tu fecha por WhatsApp.\n\n#MarkanaCafe #CoffeeCart #Lima",
  );
  await expect(lateral.getByTestId("historial")).toContainText("Editada");
});

test("HU-11: descartar con motivo y recuperar", async ({ page }) => {
  const lateral = await abrirPieza(page, "domingo");
  await lateral.getByRole("button", { name: "Descartar" }).click();
  await lateral.getByLabel(/Por qué la descartas/).fill("No usamos memes");
  await lateral.getByRole("button", { name: "Descartar pieza" }).click();
  await expect(lateral.getByTestId("estado-pieza")).toHaveText("Descartada");
  await expect(lateral.getByTestId("historial")).toContainText("No usamos memes");
  await lateral.getByRole("button", { name: "Recuperar" }).click();
  await expect(lateral.getByTestId("estado-pieza")).toHaveText("Borrador");
});

test("HU-09 CA1: Aprobar todo aprueba lo que no tiene alertas", async ({ page }) => {
  await page.goto(URL_SEMANA);
  await page.getByRole("button", { name: "Aprobar todo" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Aprobar" }).click();
  await expect(page.getByTestId("mensaje-lote")).toHaveText("5 aprobadas, 1 con alerta por revisar");
  await expect(page.locator('[data-testid="tarjeta-pieza"][data-estado="aprobada"]')).toHaveCount(6);
});
