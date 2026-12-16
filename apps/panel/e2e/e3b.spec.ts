// E3b en pantalla, a 1440 y 390 px: medios en el detalle de la pieza (HU-23), Otra voz (D135),
// Ajustes › Voces con su muestra (HU-31) y el audio en la Biblioteca.

import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { conAdmin, limpiar } from "./datos";
import { IMAGEN_PRUEBA, PUERTO_STORAGE_FALSO } from "./preparar";

test.describe.configure({ mode: "serial" });

/** Sube un archivo al Storage de mentira de e2e/preparar.ts (corre en otro proceso). */
async function subir(ruta: string, bytes: Buffer | string, tipo: string) {
  const r = await fetch(`http://127.0.0.1:${PUERTO_STORAGE_FALSO}/upload/storage/v1/b/markana-local/o?name=${encodeURIComponent(ruta)}`, {
    method: "POST",
    headers: { "content-type": tipo },
    body: Buffer.from(bytes),
  });
  expect(r.ok).toBe(true);
}

/** WAV de 0,2 s en silencio: basta para que el navegador lo acepte como audio. */
function wav(): Buffer {
  const muestras = 1600;
  const b = Buffer.alloc(44 + muestras * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + muestras * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(muestras * 2, 40);
  return b;
}

const EDL = {
  duracion_s: 10.2,
  pistas_video: [{ clip: "medios/e3b/clip.mp4", desde_s: 0, recorte: [0, 8.7], extender_s: 0, transicion: "corte" }],
  pistas_audio: [
    { archivo: "medios/e3b/v1.wav", tipo: "voz", desde_s: 0.5, volumen_db: 0, texto: "Llevamos el café a tu evento.", segundos: 2.1, voz: "narradora" },
    { archivo: "medios/e3b/v2.wav", tipo: "voz", desde_s: 2.9, volumen_db: 0, texto: "Reserva tu fecha.", segundos: 1.4, voz: "barista" },
    { archivo: "medios/e3b/m.wav", tipo: "musica", desde_s: 0, volumen_db: -10 },
  ],
  subtitulos: [],
  cierre: { logo: "l", texto: "Reserva tu fecha", segundos: 1.5 },
  mezcla: { musica_bajo_voz_db: -18, musica_sola_db: -10 },
  alerta: null,
};
const GUION = {
  guion: { duracion_s: 12, musica: "acústico suave", locucion: [] },
  audio: {
    lineas: [
      { voz: "narradora", texto: "Llevamos el café a tu evento.", estilo: "cálida" },
      { voz: "barista", texto: "Reserva tu fecha.", estilo: "cercano" },
    ],
    musica: { prompt: "Lo-fi cálido, 85 bpm" },
  },
  montaje: {},
};

async function piezaConVideo(): Promise<string> {
  return conAdmin(async (c) => {
    const { rows } = await c.query(
      `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para, modo_fuente, estado, guion_video, etiqueta_ia)
       select id, 'reel', 'Frappés para tu evento', 'Reserva tu fecha.', now() + interval '2 days', 'libro_marca', 'borrador', $1, true
         from cuentas_sociales where red = 'instagram' returning id`,
      [JSON.stringify(GUION)],
    );
    await c.query(
      `insert into montajes (pieza_id, edl, archivo_final, subtitulos, duracion_s, lufs, estado)
       values ($1, $2, 'medios/e3b/montaje.mp4', 'medios/e3b/montaje.vtt', 10.2, -14.3, 'ok')`,
      [rows[0].id, JSON.stringify(EDL)],
    );
    return rows[0].id;
  });
}

test.beforeEach(async () => {
  await limpiar();
  await conAdmin((c) => c.query("delete from montajes; delete from medios_generados"));
  await subir("medios/e3b/montaje.mp4", "MP4", "video/mp4");
  await subir("medios/e3b/montaje.vtt", "WEBVTT\n\n1\n00:00:00.500 --> 00:00:02.600\nLlevamos el café a tu evento.\n", "text/vtt");
});

test.describe("HU-23 · Ver y escuchar los medios de la pieza", () => {
  test("video: reproductor con subtítulos y silencio, voces y música, etiqueta bloqueada y Otra voz", async ({ page }) => {
    const id = await piezaConVideo();
    await page.goto(`/markana/pieza/${id}`);
    const medios = page.getByTestId("medios-pieza");
    const video = medios.getByTestId("reproductor");
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute("src", /^\/api\/markana\/archivos\?ruta=medios%2Fe3b%2Fmontaje\.mp4&expira=\d+&firma=/);
    await expect(video.locator("track")).toHaveAttribute("srclang", "es");
    await expect(medios.getByTestId("datos-montaje")).toHaveText("Duración: 10.2 s · Volumen: -14.3 LUFS");

    // La URL firmada sirve el archivo; los subtítulos llegan como WebVTT.
    const vtt = await page.request.get((await video.locator("track").getAttribute("src"))!);
    expect(vtt.headers()["content-type"]).toBe("text/vtt; charset=utf-8");

    await medios.getByRole("button", { name: "Silenciar" }).click();
    await expect(medios.getByRole("button", { name: "Activar sonido" })).toHaveAttribute("aria-pressed", "true");
    expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(true);
    await medios.getByRole("button", { name: "Ocultar subtítulos" }).click();
    await expect(medios.getByRole("button", { name: "Mostrar subtítulos" })).toBeVisible();
    expect(await video.evaluate((v: HTMLVideoElement) => v.textTracks[0]?.mode)).toBe("hidden");

    const guion = medios.getByTestId("guion-audio");
    await expect(guion.getByRole("listitem")).toHaveText(["Narradora (cálida): «Llevamos el café a tu evento.»", "Barista (cercano): «Reserva tu fecha.»"]);
    await expect(guion).toContainText("Música: Lo-fi cálido, 85 bpm");

    const etiqueta = medios.getByRole("switch", { name: "Etiqueta de IA" });
    await expect(etiqueta).toBeDisabled();
    await expect(etiqueta).toHaveAttribute("aria-checked", "true");
    await expect(medios.getByText("Bloqueada: la imagen o el video se hicieron con IA.")).toBeVisible();

    await medios.getByTestId("rehacer").getByRole("button", { name: "Otra voz" }).click();
    await expect(medios.getByRole("status")).toHaveText("Rehaciendo el video. Tarda unos minutos; te avisamos en la campana.");
    await expect(medios.getByText("Montando el video…")).toBeVisible();
    await expect(medios.getByRole("button", { name: "Otra música" })).toBeDisabled();
  });

  test("D172 · Grabar mi voz: subir la voz de cada línea y montar el video con ella", async ({ page }) => {
    const id = await piezaConVideo();
    await page.goto(`/markana/pieza/${id}`);
    const grabar = page.getByTestId("grabar-mi-voz");
    const lineas = grabar.getByTestId("linea-grabar");
    await expect(lineas).toHaveCount(2);
    await expect(lineas.first()).toContainText("«Llevamos el café a tu evento.»");
    await expect(lineas.nth(1)).toContainText("«Reserva tu fecha.»");
    const montar = grabar.getByRole("button", { name: "Montar con mi voz" });
    await expect(montar).toBeDisabled();
    await expect(grabar).toContainText("Falta grabar 2 de 2 líneas.");

    for (const n of [1, 2]) {
      await grabar.getByLabel(`Subir audio de la línea ${n}`).setInputFiles({ name: `linea-${n}.wav`, mimeType: "audio/wav", buffer: wav() });
      await expect(lineas.nth(n - 1)).toHaveAttribute("data-grabada", "si");
    }
    await expect(grabar.getByLabel("Tu grabación de la línea 1")).toHaveAttribute("src", /ruta=grabaciones%2F/);
    await expect(grabar).toContainText("Todas las líneas están grabadas.");
    const { rows } = await conAdmin((c) => c.query("select linea, tipo from grabaciones_voz where pieza_id = $1 order by linea", [id]));
    expect(rows).toEqual([{ linea: 0, tipo: "audio/wav" }, { linea: 1, tipo: "audio/wav" }]);
    // En el celular entra sin scroll horizontal.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await montar.click();
    await expect(page.getByTestId("medios-pieza").getByRole("status")).toHaveText("Rehaciendo el video. Tarda unos minutos; te avisamos en la campana.");
  });

  test("tu foto tal cual: tú decides la etiqueta; sin video no hay botones para rehacer", async ({ page }) => {
    const id = await conAdmin(async (c) => {
      const { rows } = await c.query(
        `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para, modo_fuente, estado, archivo, etiqueta_ia)
         select id, 'post', 'Foto del evento', 'Arma tu evento.', now() + interval '2 days', 'foto_tal_cual', 'borrador', $1, false
           from cuentas_sociales where red = 'instagram' returning id`,
        [IMAGEN_PRUEBA],
      );
      return rows[0].id;
    });
    await page.goto(`/markana/pieza/${id}`);
    const medios = page.getByTestId("medios-pieza");
    await expect.poll(() => medios.getByTestId("imagen-pieza").evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBeGreaterThan(0);
    await expect(medios.getByTestId("rehacer")).toHaveCount(0);
    const etiqueta = medios.getByRole("switch", { name: "Etiqueta de IA" });
    await expect(etiqueta).toHaveText("Etiqueta de IA: no");
    await etiqueta.click();
    await expect(etiqueta).toHaveAttribute("aria-checked", "true");
    const fila = await conAdmin(async (c) => (await c.query("select etiqueta_ia from piezas where id = $1", [id])).rows[0]);
    expect(fila.etiqueta_ia).toBe(true);
  });
});

test.describe("HU-31 · Ajustes › Voces", () => {
  test.afterEach(async () => {
    await conAdmin((c) =>
      // Vuelve a las voces iniciales de 016_modelos_google.sql (D155).
      c.query(`update voces set proveedor_id = (select id from proveedores_medios where clave = 'google_tts_chirp3'),
                 voz_id = case clave when 'narradora' then 'es-US-Chirp3-HD-Kore' when 'barista' then 'es-US-Chirp3-HD-Puck' else 'es-US-Chirp3-HD-Leda' end,
                 muestra_firma = null, muestra_archivo = null, muestra_estado = null, muestra_error = null, muestra_pedida_en = null`),
    );
    await conAdmin((c) => c.query(`truncate voces_guardadas`)); // D170
    await conAdmin((c) => c.query(`update marca set voces_propias = false`)); // D172
  });

  test("las tres voces; cambiar la del barista y guardar; la muestra en caché suena al instante", async ({ page }) => {
    // Muestra ya generada para la narradora con su configuración actual.
    await conAdmin(async (c) => {
      const { rows } = await c.query(
        `select p.clave as proveedor, v.voz_id, v.idioma, v.estilo from voces v join proveedores_medios p on p.id = v.proveedor_id where v.clave = 'narradora'`,
      );
      const f = rows[0];
      const firma = createHash("sha256").update(`${f.proveedor}|${f.voz_id}|${f.idioma}|${f.estilo ?? ""}`).digest("hex").slice(0, 32);
      await c.query(
        `update voces set muestra_firma = $1, muestra_archivo = 'muestras/voces/narradora.wav', muestra_estado = 'ok', muestra_pedida_en = now() where clave = 'narradora'`,
        [firma],
      );
    });
    await subir("muestras/voces/narradora.wav", wav(), "audio/wav");

    await page.goto("/markana/ajustes#voces");
    await expect(page.getByRole("heading", { name: "Voces" })).toBeVisible();
    for (const clave of ["narradora", "barista", "cliente"]) await expect(page.getByTestId(`voz-${clave}`)).toBeVisible();

    const narradora = page.getByTestId("voz-narradora");
    const audio = narradora.getByLabel("Muestra de Narradora");
    await expect(audio).toHaveAttribute("src", /^\/api\/markana\/archivos\?ruta=muestras%2Fvoces%2Fnarradora\.wav/);
    await narradora.getByRole("button", { name: "Escuchar muestra" }).click();
    await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.readyState)).toBeGreaterThan(0);

    // D170: la voz de ElevenLabs se guarda en Mis voces con un nombre y se elige por ese nombre.
    const mis = page.getByTestId("mis-voces");
    await mis.getByLabel("Nombre de la voz nueva").fill("Voz de prueba");
    await mis.getByLabel("Proveedor de la voz nueva").selectOption("elevenlabs");
    await mis.getByLabel("ID de la voz nueva").fill("pNInz6obpgDQGcFmaJgB");
    await mis.getByRole("button", { name: "Guardar en Mis voces" }).click();
    await expect(mis.getByRole("status")).toHaveText("«Voz de prueba» quedó en Mis voces. Ya puedes elegirla en cada papel.");

    const barista = page.getByTestId("voz-barista");
    await barista.getByLabel("Proveedor de Barista").selectOption("elevenlabs");
    await barista.getByLabel("Voz de Barista").selectOption({ label: "Voz de prueba" });
    await expect(barista.getByRole("button", { name: "Escuchar muestra" })).toBeDisabled();
    await expect(barista.getByText("Guarda el cambio para escuchar la nueva voz.")).toBeVisible();
    await barista.getByRole("button", { name: "Guardar voz" }).click();
    await expect(barista.getByRole("status")).toHaveText("Guardado. El siguiente video ya usa esta voz.");
    const fila = await conAdmin(
      async (c) => (await c.query(`select p.clave, v.voz_id from voces v join proveedores_medios p on p.id = v.proveedor_id where v.clave = 'barista'`)).rows[0],
    );
    expect(fila).toEqual({ clave: "elevenlabs", voz_id: "pNInz6obpgDQGcFmaJgB" });
    // D170: el papel muestra el nombre, Mis voces dice quién la usa y el ID no aparece en la pantalla.
    await expect(barista.getByTestId("voz-actual")).toContainText("Voz de prueba");
    await expect(mis.getByTestId("mi-voz")).toContainText("En uso: Barista");
    await expect(mis.getByRole("button", { name: "Borrar" })).toBeDisabled();
    await expect(page.locator("main")).not.toContainText("pNInz6obpgDQGcFmaJgB");
    // En el celular, Mis voces entra en la pantalla sin scroll horizontal.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    // Sin muestra: se pide al worker (el de mentira acepta y no genera nada).
    await barista.getByRole("button", { name: "Escuchar muestra" }).click();
    await expect(barista.getByRole("button", { name: "Generando muestra…" })).toBeDisabled();
  });

  test("D172 · «Grabo yo las voces» se activa en Ajustes y lo explica", async ({ page }) => {
    await page.goto("/markana/ajustes#voces");
    const bloque = page.getByTestId("voces-propias");
    const interruptor = bloque.getByRole("switch", { name: "Grabo yo las voces" });
    await expect(interruptor).toHaveAttribute("aria-checked", "false");
    await interruptor.click();
    await expect(interruptor).toHaveAttribute("aria-checked", "true");
    await expect(bloque).toContainText("«Falta grabar tu voz»");
    const { rows } = await conAdmin((c) => c.query("select voces_propias from marca"));
    expect(rows[0].voces_propias).toBe(true);
  });
});

test("Biblioteca: una voz generada se escucha en el elemento abierto", async ({ page }) => {
  await subir("medios/e3b/v1.wav", wav(), "audio/wav");
  await conAdmin(async (c) => {
    const { rows } = await c.query(
      `insert into piezas (cuenta_social_id, formato, idea, programada_para)
       select id, 'reel', 'Frappés en el cumpleaños', now() + interval '1 day' from cuentas_sociales where red = 'instagram' returning id`,
    );
    await c.query(
      `insert into medios_generados (pieza_id, proveedor_id, tipo, rol, prompt, archivo, estado, costo_usd)
       select $1, id, 'voz', 'voz', 'Llevamos el café a tu evento.', 'medios/e3b/v1.wav', 'ok', 0.002 from proveedores_medios where clave = 'google_tts_chirp3'`,
      [rows[0].id],
    );
  });
  await page.goto("/markana/biblioteca?origen=generado");
  const items = page.getByTestId("cuadricula").getByRole("listitem");
  await expect(items).toHaveCount(1);
  await items.first().getByRole("link").click();
  const audio = page.getByTestId("elemento-abierto").getByTestId("reproductor-audio");
  await expect(audio).toBeVisible();
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.readyState)).toBeGreaterThan(0);
});
