// D2c en pantalla, a 1440 y 390 px: Resultados y el reporte del Analista (HU-27).

import { expect, test } from "@playwright/test";
import { fechaLima } from "../lib/hora";
import { conAdmin, limpiar } from "./datos";

test.describe.configure({ mode: "serial" });

const DIA = 86_400_000;
let ids: Record<string, string>;

test.beforeEach(async () => {
  await limpiar();
  ids = await conAdmin(async (c) => {
    await c.query("delete from pasos_ejecucion; delete from ejecuciones");
    const { rows: cuentas } = await c.query(`select id, red from cuentas_sociales`);
    const { rows: tt } = await c.query(`insert into cuentas_sociales (red, handle, publica_auto) values ('tiktok', '@markana_cafe', false) returning id`);
    const de = (red: string) => (red === "tiktok" ? tt[0].id : cuentas.find((r) => r.red === red).id);
    const pub = async (red: string, haceDias: number, texto: string, alcance: number | null, guardados: number | null = null) => {
      const cuando = new Date(Date.now() - haceDias * DIA);
      const { rows } = await c.query(
        `insert into piezas (cuenta_social_id, formato, estado, programada_para, publicada_en, texto, enlace)
         values ($1, 'imagen', 'publicada', $2, $2, $3, $4) returning id`,
        [de(red), cuando, texto, red === "instagram" ? "https://www.instagram.com/p/ABC123/" : null],
      );
      if (alcance !== null) {
        await c.query(`insert into metricas (pieza_id, fecha, alcance, guardados) values ($1, $2, $3, $4)`, [
          rows[0].id,
          fechaLima(new Date()),
          alcance,
          guardados,
        ]);
      }
      return rows[0].id as string;
    };
    const r = {
      latte: await pub("instagram", 1, "Latte art para tu baby shower.", 820, 31),
      frappe: await pub("instagram", 3, "Frappé de chocolate para los niños.", 410, 12),
      empresa: await pub("facebook", 2, "Café para la reunión de tu equipo.", 260, null),
      tiktok: await pub("tiktok", 2, "Así llega el carrito a tu evento.", null),
      vieja: await pub("instagram", 10, "Pieza de la semana anterior.", 500, 5),
    };
    const { rows: e } = await c.query(`insert into ejecuciones (tipo, estado) values ('plan_semanal', 'ok') returning id`);
    await c.query(
      `insert into pasos_ejecucion (ejecucion_id, agente_id, modelo_id, estado, salida)
       select $1, a.id, (select id from modelos_ia limit 1), 'ok', $2 from agentes a where a.clave = 'analista'`,
      [
        e[0].id,
        JSON.stringify({
          semana: { desde: fechaLima(new Date(Date.now() - 7 * DIA)), hasta: fechaLima(new Date(Date.now() - DIA)) },
          piezas_analizadas: 4,
          mejores: [{ pieza_id: r.latte, por_que: "Las manos con el latte art en primer plano." }],
          peores: [{ pieza_id: r.empresa, por_que: "El texto era largo." }],
          aprendizajes: ["Las manos con la bebida rinden más.", "Las 9 de la mañana funcionan bien."],
          cambios_proxima_semana: ["Más reels de 12 segundos."],
          confianza: "media",
        }),
      ],
    );
    return r;
  });
});

test("totales, variación y gráficos del período de 7 días", async ({ page, isMobile }) => {
  await page.goto("/markana/resultados?periodo=7");
  await expect(page.getByRole("heading", { name: "Resultados", level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "7 días" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("total-piezas").getByTestId("valor")).toHaveText("4");
  await expect(page.getByTestId("total-alcance").getByTestId("valor")).toHaveText("1,490");
  await expect(page.getByTestId("total-alcance").getByTestId("variacion")).toContainText("+198 %");
  await expect(page.getByTestId("total-mensajes").getByTestId("valor")).toHaveText("—");

  const red = page.getByTestId("grafico-red").getByTestId("barra");
  await expect(red).toHaveCount(3);
  await expect(red.nth(0)).toHaveAttribute("data-clave", "instagram");
  await expect(red.nth(2)).toHaveAttribute("data-clave", "tiktok");
  // El detalle aparece al pasar el mouse o, en el celular, al tocar la barra.
  const tooltip = red.nth(0).getByRole("tooltip");
  await expect(tooltip).toBeHidden();
  const marca = red.nth(0).locator("[tabindex='0']");
  if (isMobile) await marca.tap();
  else await marca.hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveText("Instagram: 1,230 de alcance · 2 piezas");

  // Con 011 (F3a) la columna existe; estas piezas de prueba no tienen combinación.
  await expect(page.getByTestId("grafico-combinacion")).toContainText("Ninguna pieza del período tiene combinación.");
});

test("30 días incluye la pieza anterior; la tabla se ordena por cualquier métrica", async ({ page }) => {
  await page.goto("/markana/resultados");
  await expect(page.getByRole("link", { name: "30 días" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("total-piezas").getByTestId("valor")).toHaveText("5");
  const filas = page.getByTestId("fila-pieza");
  await expect(filas.first()).toHaveAttribute("data-id", ids.latte);
  await page.getByRole("button", { name: "Alcance" }).click();
  await expect(filas.nth(0)).toHaveAttribute("data-id", ids.latte);
  await expect(filas.nth(1)).toHaveAttribute("data-id", ids.vieja);
  await expect(filas.nth(4)).toHaveAttribute("data-id", ids.tiktok); // sin métricas, al final
  await page.getByRole("button", { name: "Alcance" }).click();
  await expect(filas.nth(0)).toHaveAttribute("data-id", ids.empresa);
  await expect(page.getByRole("columnheader", { name: /Alcance/ })).toHaveAttribute("aria-sort", "ascending");
  await expect(filas.filter({ has: page.getByText("Sin métricas automáticas") })).toHaveCount(1);
  await expect(page.locator(`[data-id="${ids.latte}"]`).getByRole("link", { name: "Ver la publicación" })).toHaveAttribute(
    "href",
    "https://www.instagram.com/p/ABC123/",
  );
});

test("la tarjeta del reporte muestra mejores, peores, aprendizajes, cambios y confianza", async ({ page }) => {
  await page.goto("/markana/resultados");
  const r = page.getByTestId("reporte");
  await expect(r.getByTestId("confianza")).toHaveText("Confianza media");
  await expect(r).toContainText("Lo que mejor funcionó");
  await expect(r.getByRole("link", { name: /Latte art para tu baby shower/ })).toHaveAttribute("href", `/markana/pieza/${ids.latte}`);
  await expect(r).toContainText("El texto era largo.");
  await expect(r).toContainText("Las manos con la bebida rinden más.");
  await expect(r).toContainText("Más reels de 12 segundos.");
  await expect(r).toContainText("4 piezas");
});

test("sin datos lo dice, y Resultados está en el menú", async ({ page }) => {
  await conAdmin(async (c) => {
    await c.query("delete from pasos_ejecucion; delete from metricas; delete from aprobaciones; delete from piezas");
  });
  await page.goto("/markana/inicio");
  await page.getByRole("link", { name: "Resultados" }).click();
  await expect(page).toHaveURL(/\/markana\/resultados$/);
  await expect(page.getByTestId("grafico-red")).toContainText("No hay piezas publicadas");
  await expect(page.getByTestId("reporte")).toContainText("Todavía no hay reporte");
  await expect(page.getByText("No hay piezas publicadas en este período.").last()).toBeVisible();
});
