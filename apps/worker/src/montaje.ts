// E3b: rehacer una parte del video de una pieza en borrador, desde el panel. PARTE es:
//   voz      «Otra voz»: cada línea pasa a la voz siguiente del catálogo; se conserva la música.
//   musica   «Otra música»: una pista nueva con el mismo prompt; se conservan las voces.
//   montaje  «Volver a montar»: mismas voces y música, render nuevo (por ejemplo, después de
//            subir el logo o de cambiar una voz en Ajustes).
//   mi_voz   «Montar con mi voz» (D172): las grabaciones del dueño en lugar de las voces con IA;
//            se conserva la música. Hace falta una grabación por cada línea del guion.
// Los clips no se vuelven a generar: se usan los del último montaje (D135).

import { almacenDesdeEntorno } from './almacen.js';
import { avisar } from './avisos.js';
import { pareceIngles } from './audio/idioma.js';
import { cargarVoces } from './audio/index.js';
import { cargarAgentes, cargarValores } from './config.js';
import { lineasDeVoz, montarVideoDePieza, promptDeMusica, siguienteVoz, type OrigenMontaje, type Previo } from './editor/index.js';
import type { Edl, VozEntrada } from './editor/edl.js';
import { llamarAgente } from './especialista.js';
import type { Mensaje } from './ia.js';
import { extraerJson } from './json.js';
import { duracion } from './medios/ffmpeg.js';
import { elegirProveedores, formatoDePieza, opcionesMediosDesdeEntorno, type Eleccion, type TipoConfig } from './medios/index.js';
import { lineasSinGrabar, vocesDeGrabaciones, type Grabacion } from './voz-propia.js';
import type { ConfigAgente, Dependencias } from './tipos.js';

export const PARTES = { voz: 'otra_voz', musica: 'otra_musica', montaje: 'volver_a_montar', mi_voz: 'mi_voz' } as const satisfies Record<string, OrigenMontaje>;
export type Parte = keyof typeof PARTES;

export type ResultadoMontaje =
  | { estado: 'ok'; ejecucionId: string; piezaId: string; montajeId: string; archivo: string }
  | { estado: 'error'; motivo: string; ejecucionId?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOMBRE: Record<Parte, string> = { voz: 'con otra voz', musica: 'con otra música', montaje: 'montado otra vez', mi_voz: 'con tu voz' };

const json = (v: unknown): Record<string, unknown> => {
  if (!v) return {};
  try {
    const o = typeof v === 'string' ? JSON.parse(v) : v;
    return o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

/** Intentos del Productor de audio para pasar a inglés el prompt de la música (D165). */
export const INTENTOS_MUSICA_EN_INGLES = 2;

/**
 * D165: «Otra música» en una pieza de antes de D163 reusa un prompt en español, y Lyria solo acepta
 * inglés. Si el prompt no está en inglés, el Productor de audio lo reescribe (mismo género,
 * instrumentos, bpm, ánimo y duración) y se devuelve el audio con el prompt nuevo. Si ya está en
 * inglés, devuelve null y no llama a nadie.
 */
export async function musicaEnIngles(
  deps: Dependencias,
  ejecucionId: string,
  productorAudio: () => Promise<ConfigAgente | undefined>,
  audio: Record<string, unknown>,
  guion: Record<string, unknown>,
): Promise<Record<string, unknown> | null> {
  const prompt = promptDeMusica(audio, guion);
  if (!prompt || pareceIngles(prompt)) return null;
  const agente = await productorAudio();
  if (!agente) throw new Error('El prompt de la música está en español y no está activo el Productor de audio para pasarlo a inglés.');
  const mensajes: Mensaje[] = [
    {
      rol: 'user',
      contenido: [
        `Esta pieza ya tiene su música, pero el prompt está en español: «${prompt}».`,
        'El generador de música (Lyria) solo acepta inglés. Reescríbelo en inglés con el mismo género, instrumentos, bpm, ánimo y duración.',
        'No nombres canciones, villancicos ni artistas.',
        'Responde solo el JSON: {"musica": {"prompt": "..."}}',
      ].join('\n'),
    },
  ];
  for (let intento = 1; intento <= INTENTOS_MUSICA_EN_INGLES; intento++) {
    const texto = await llamarAgente(deps, ejecucionId, agente, mensajes);
    let nuevo: unknown;
    try {
      const j = extraerJson(texto) as any;
      nuevo = typeof j?.musica === 'string' ? j.musica : (j?.musica?.prompt ?? j?.prompt);
    } catch {
      nuevo = undefined;
    }
    if (typeof nuevo === 'string' && nuevo.trim() && pareceIngles(nuevo)) {
      const antes = audio.musica && typeof audio.musica === 'object' && !Array.isArray(audio.musica) ? (audio.musica as Record<string, unknown>) : {};
      return { ...audio, musica: { ...antes, prompt: nuevo.trim() } };
    }
    mensajes.push(
      { rol: 'assistant', contenido: texto },
      { rol: 'user', contenido: 'Ese prompt no está en inglés o no es el JSON pedido. Responde solo {"musica": {"prompt": "..."}} con el prompt en inglés.' },
    );
  }
  throw new Error('El Productor de audio no pudo pasar a inglés el prompt de la música.');
}

export async function rehacerMontaje(deps: Dependencias): Promise<ResultadoMontaje> {
  const { db, variables } = deps;
  const { rows: ej } = await db.query(`insert into ejecuciones (tipo, estado) values ('montaje', 'en_curso') returning id`);
  const ejecucionId: string = ej[0].id;
  let nombreMarca: string = deps.marca;
  const piezaId = variables.PIEZA_ID ?? '';
  try {
    const { valores } = await cargarValores(deps);
    nombreMarca = valores.marca;
    const parte = variables.PARTE as Parte;
    if (!UUID.test(piezaId)) throw new Error('Falta PIEZA_ID o no es válido.');
    if (!(parte in PARTES)) throw new Error('PARTE debe ser voz, musica, montaje o mi_voz.');

    const { rows } = await db.query(`select id, idea, formato, estado, guion_video, prompt_imagen, medios_de from piezas where id = $1`, [piezaId]);
    const pieza = rows[0];
    if (!pieza) throw new Error('La pieza no existe.');
    if (pieza.estado !== 'borrador') throw new Error('Solo se rehace el video de una pieza en borrador.');
    const { rows: ultimos } = await db.query(
      `select edl from montajes where pieza_id = any($1::uuid[]) and estado in ('ok', 'error') order by creado_en desc limit 1`,
      // Una alternativa que copió el video usa el montaje de la pieza de origen (D143).
      [[piezaId, pieza.medios_de ?? piezaId]],
    );
    if (!ultimos[0]) throw new Error('Esta pieza todavía no tiene un video montado.');
    const edl = ultimos[0].edl as Edl;

    const g = json(pieza.guion_video);
    const datos = { id: piezaId, guion: json(g.guion), audio: json(g.audio), montaje: json(g.montaje) };
    const formato = formatoDePieza(pieza.formato, json(pieza.prompt_imagen).formato);
    const clips = [...new Set(edl.pistas_video.map((p) => p.clip))].map((archivo) => ({ archivo }));
    const vocesPrevias: VozEntrada[] = edl.pistas_audio
      .filter((a) => a.tipo === 'voz' && a.texto && a.segundos)
      .map((a) => ({ archivo: a.archivo, segundos: a.segundos!, texto: a.texto!, desde_s: a.desde_s, voz: a.voz }));
    const musicaPrevia = edl.pistas_audio.find((a) => a.tipo === 'musica');

    const opciones = deps.medios ?? opcionesMediosDesdeEntorno();
    const elecciones = new Map<TipoConfig, Eleccion>();
    const previo: Previo = {};
    const almacen = deps.almacen ?? almacenDesdeEntorno(deps.marca);
    if (parte === 'mi_voz') {
      // D172: una grabación del dueño por cada línea del guion; se conserva la música.
      const lineas = lineasDeVoz(datos.audio, datos.guion);
      if (!lineas.length) throw new Error('El guion de este video no tiene locución.');
      const { rows: grabaciones } = await db.query<Grabacion>(
        `select linea, archivo from grabaciones_voz where pieza_id = $1 order by linea`,
        [piezaId],
      );
      const faltan = lineasSinGrabar(lineas, grabaciones);
      if (faltan.length) throw new Error(`Falta grabar ${faltan.length === 1 ? 'la línea' : 'las líneas'} ${faltan.map((i) => i + 1).join(', ')} de tu voz.`);
      const segundos = new Map<string, number>();
      for (const g of grabaciones) segundos.set(g.archivo, await duracion(await almacen.leer(g.archivo)));
      previo.voces = vocesDeGrabaciones(lineas, grabaciones, segundos);
      previo.musica = musicaPrevia ? { archivo: musicaPrevia.archivo } : null;
    } else if (parte === 'voz') {
      elecciones.set('voz', await elegirProveedores(deps, 'voz', opciones));
      if (!elecciones.get('voz')!.habilitado) throw new Error('La voz está apagada en Ajustes › Medios.');
      if (!lineasDeVoz(datos.audio, datos.guion).length) throw new Error('El guion de este video no tiene locución.');
      // Cada clave del guion pasa a la voz siguiente de la que sonó la última vez.
      const siguiente = siguienteVoz([...(await cargarVoces(db)).keys()]);
      const rotar = new Map<string, string>();
      lineasDeVoz(datos.audio, datos.guion).forEach((l, i) => {
        const uso = vocesPrevias[i]?.voz ?? l.voz;
        if (!rotar.has(l.voz)) rotar.set(l.voz, siguiente.get(uso) ?? uso);
      });
      previo.rotarVoces = rotar;
      previo.musica = musicaPrevia ? { archivo: musicaPrevia.archivo } : null;
    } else if (parte === 'musica') {
      elecciones.set('musica', await elegirProveedores(deps, 'musica', opciones));
      if (!elecciones.get('musica')!.habilitado) throw new Error('La música está apagada en Ajustes › Medios.');
      // Una pieza de antes de D163 tiene la música en español: se pasa a inglés y se guarda (D165).
      const audioIngles = await musicaEnIngles(deps, ejecucionId, async () => (await cargarAgentes(db, valores)).get('productor_audio'), datos.audio, datos.guion);
      if (audioIngles) {
        datos.audio = audioIngles;
        await db.query(`update piezas set guion_video = $2 where id = $1`, [piezaId, JSON.stringify({ ...g, audio: audioIngles })]);
      }
      previo.voces = vocesPrevias;
    } else {
      previo.voces = vocesPrevias;
      previo.musica = musicaPrevia ? { archivo: musicaPrevia.archivo } : null;
    }

    const montado = await montarVideoDePieza(deps, almacen, datos, clips, formato, elecciones, opciones, previo, PARTES[parte]);
    await db.query(`update piezas set archivo = $2, alerta = $3 where id = $1`, [piezaId, montado.archivo, montado.alerta]);
    await db.query(`update ejecuciones set estado = 'ok', terminada_en = now() where id = $1`, [ejecucionId]);
    const idea = String(pieza.idea ?? 'tu pieza').slice(0, 60);
    await avisar(db, 'pieza_lista', `${nombreMarca}: el video de «${idea}» está listo ${NOMBRE[parte]}`, `/pieza/${piezaId}`);
    deps.log.info(`montaje ${ejecucionId}: pieza ${piezaId} ${parte} → ${montado.archivo}`);
    return { estado: 'ok', ejecucionId, piezaId, montajeId: montado.montajeId, archivo: montado.archivo };
  } catch (e) {
    const motivo = (e as Error).message;
    deps.log.error(`montaje ${ejecucionId}: ${motivo}`);
    await db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [ejecucionId]);
    await avisar(db, 'error', `${nombreMarca}: no se pudo rehacer el video. ${motivo}`, UUID.test(piezaId) ? `/pieza/${piezaId}` : `/registro?ejecucion=${ejecucionId}`);
    return { estado: 'error', motivo, ejecucionId };
  }
}
