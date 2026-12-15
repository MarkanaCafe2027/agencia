// E2c en pantalla, a 1440 y 390 px: Ajustes › Medios (HU-29) y Ajustes › Estilo (HU-30).

import { expect, test } from "@playwright/test";
import { conAdmin, enLima, insertarPieza, limpiar, TEXTO_OK } from "./datos";

test.describe.configure({ mode: "serial" });

async function restaurar() {
  await conAdmin(async (c) => {
    await c.query("delete from medios_generados");
    await c.query(`update medios_config set habilitado = false, respaldo_id = null, limite_mensual_usd = 10,
                     proveedor_id = (select id from proveedores_medios where clave = case medios_config.tipo when 'imagen' then 'vertex_gemini_imagen' when 'video' then 'vertex_veo' when 'voz' then 'google_tts_chirp3' else 'vertex_lyria' end)`);
    await c.query("delete from reglas_estilo");
    await c.query(`insert into reglas_estilo (tipo, valor) values ('max_emojis', '2'), ('max_hashtags', '3'), ('max_exclamaciones', '1'),
                     ('frase_prohibida', 'descubre'), ('frase_prohibida', 'sumérgete'), ('frase_prohibida', 'estimado cliente')`);
  });
}

test.beforeEach(async () => {
  await limpiar();
  await restaurar();
});
test.afterEach(restaurar);

const config = (tipo: string) =>
  conAdmin(async (c) =>
    (
      await c.query(
        `select p.clave, m.habilitado, m.limite_mensual_usd::float8 as limite, r.clave as respaldo
           from medios_config m join proveedores_medios p on p.id = m.proveedor_id left join proveedores_medios r on r.id = m.respaldo_id
          where m.tipo = $1`,
        [tipo],
      )
    ).rows[0],
  );

test.describe("HU-29 · Ajustes › Medios", () => {
  test("cambia el proveedor, enciende el interruptor y guarda el límite; un límite negativo muestra el error", async ({ page }) => {
    await page.goto("/markana/ajustes");
    await expect(page.locator('[data-testid^="medio-"]')).toHaveCount(4);
    // Voz y música (006_audio.sql) aparecen apagadas y dicen qué pasa con los videos.
    await expect(page.getByTestId("medio-voz").getByText("Apagada: los videos van sin locución, solo con música y texto en pantalla.")).toBeVisible();
    await expect(page.getByTestId("medio-musica").getByText("Apagada: los videos van sin música.")).toBeVisible();
    const imagen = page.getByTestId("medio-imagen");
    // D155: Gemini 2.5 Flash Image ya trae su ID y su costo; FLUX sigue con el modelo de ejemplo.
    await expect(imagen.getByText("US$0.0390 por imagen")).toBeVisible();
    await expect(imagen.getByText(/Antes de encenderlo/)).toHaveCount(0);

    await imagen.getByLabel("Proveedor de imagen").selectOption("flux");
    await expect(imagen.getByRole("status")).toHaveText("Guardado");
    await expect(imagen.getByText("US$0.0140 por imagen")).toBeVisible();
    await expect(imagen.getByText("Antes de encenderlo: falta el ID del modelo")).toBeVisible();

    const interruptor = imagen.getByRole("switch", { name: "Generar imagen" });
    await expect(interruptor).toHaveAttribute("aria-checked", "false");
    await interruptor.click();
    await expect(interruptor).toHaveAttribute("aria-checked", "true");
    await expect(interruptor).toHaveText("Encendido");

    const limite = imagen.getByLabel("Límite mensual de imagen en dólares");
    await limite.fill("-1");
    await imagen.getByRole("button", { name: "Guardar límite" }).click();
    await expect(imagen.getByRole("alert")).toHaveText("El límite mensual no puede ser negativo.");
    await limite.fill("5");
    await imagen.getByRole("button", { name: "Guardar límite" }).click();
    await expect(imagen.getByRole("status")).toHaveText("Guardado");

    expect(await config("imagen")).toEqual({ clave: "flux", habilitado: true, limite: 5, respaldo: null });
    expect(await config("video")).toMatchObject({ clave: "vertex_veo", habilitado: false });
  });

  test("respaldo y barra de gasto: cerca del límite se dice con palabras", async ({ page }) => {
    const cuenta = await limpiar();
    const pieza = await insertarPieza(cuenta, "borrador", enLima("2026-12-30", "12:00"), TEXTO_OK);
    await conAdmin((c) =>
      c.query(
        `update medios_config set limite_mensual_usd = 5 where tipo = 'video';
         insert into medios_generados (pieza_id, proveedor_id, tipo, prompt, estado, costo_usd)
         select '${pieza}', id, 'video', 'Steam rising', 'ok', 4.80 from proveedores_medios where clave = 'kling_video'`,
      ),
    );
    await page.goto("/markana/ajustes#medios");
    const video = page.getByTestId("medio-video");
    const barra = video.getByRole("progressbar", { name: "Gasto del mes en Video" });
    await expect(barra).toHaveAttribute("aria-valuenow", "96");
    await expect(video.getByText("Cerca del límite")).toBeVisible();
    await expect(video.getByText("Apagado: no se genera ningún video y el plan no propone piezas de video.")).toBeVisible();

    await video.getByLabel("Respaldo de video").selectOption("kling_video");
    await expect(video.getByRole("status")).toHaveText("Guardado");
    expect((await config("video")).respaldo).toBe("kling_video");
    await expect(video.getByLabel("Respaldo de video").locator('option[value="vertex_veo"]')).toBeDisabled();
  });
});

test.describe("HU-30 · Ajustes › Estilo", () => {
  test("probar un texto en vivo, cambiar máximos y frases, y guardar", async ({ page }) => {
    await page.goto("/markana/ajustes#estilo");
    const estilo = page.getByTestId("ajustes-estilo");
    const resultado = estilo.getByTestId("resultado-prueba");
    await expect(estilo.getByRole("button", { name: "Guardar reglas" })).toBeDisabled();

    // CA1: con máximo 2, un texto con 3 emojis muestra el problema.
    await estilo.getByLabel("Probar un texto").fill("Café ☕ frappé 🥤 y fiesta 🎉. Arma tu evento.");
    await expect(resultado).toContainText("Tiene 3 emojis; el máximo es 2.");

    await estilo.getByLabel("Máximo de emojis").fill("3");
    await expect(resultado).toContainText("Cumple todas las reglas.");
    await expect(resultado).toContainText("todavía sin guardar");

    await estilo.getByLabel("Nueva frase prohibida").fill("imperdible");
    await estilo.getByRole("button", { name: "Agregar" }).click();
    await expect(estilo.getByTestId("frases-prohibidas")).toContainText("imperdible");
    await estilo.getByLabel("Probar un texto").fill("Un evento imperdible. Arma tu evento.");
    await expect(resultado).toContainText('Usa la frase prohibida "imperdible".');

    await estilo.getByRole("button", { name: "Quitar «estimado cliente»" }).click();
    await estilo.getByRole("button", { name: "Guardar reglas" }).click();
    await expect(estilo.getByRole("status")).toContainText("Guardado");
    await expect(resultado).not.toContainText("todavía sin guardar");

    const filas = await conAdmin(async (c) => (await c.query("select tipo, valor from reglas_estilo order by tipo, valor")).rows);
    expect(filas).toEqual([
      { tipo: "frase_prohibida", valor: "descubre" },
      { tipo: "frase_prohibida", valor: "imperdible" },
      { tipo: "frase_prohibida", valor: "sumérgete" },
      { tipo: "max_emojis", valor: "3" },
      { tipo: "max_exclamaciones", valor: "1" },
      { tipo: "max_hashtags", valor: "3" },
    ]);
  });

  test("un máximo fuera de rango no se guarda y lo explica", async ({ page }) => {
    await page.goto("/markana/ajustes#estilo");
    const estilo = page.getByTestId("ajustes-estilo");
    await estilo.getByLabel("Máximo de exclamaciones").fill("4");
    await estilo.getByRole("button", { name: "Guardar reglas" }).click();
    await expect(estilo.getByRole("alert")).toHaveText("El máximo de exclamaciones va de 0 a 3.");
    await estilo.getByRole("button", { name: "Deshacer cambios" }).click();
    await expect(estilo.getByLabel("Máximo de exclamaciones")).toHaveValue("1");
  });
});
