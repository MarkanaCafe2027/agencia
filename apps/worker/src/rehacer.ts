// HU-12 (Paso 9.4): TAREA=rehacer con FEEDBACK_ID. El panel ya guardó el feedback, creó la
// ejecución y dejó la pieza en «rehaciendo». El Director, en modo rehacer, llama solo a los
// especialistas de lo marcado; lo no marcado se copia de la original (mismos archivos, sin
// regenerar ni gastar). Las alternativas quedan en borrador con version + 1, pieza_padre_id y
// vigente = false hasta que el dueño elige una (HU-13, D143).

import { separarHashtags } from '@agencia/estilo';
import { z } from 'zod';
import { almacenDesdeEntorno } from './almacen.js';
import { avisar } from './avisos.js';
import { cargarAgentes, cargarValores, fechaLima } from './config.js';
import { montarVideoDePieza } from './editor/index.js';
import type { Edl } from './editor/edl.js';
import { conversarDirector, type Validacion } from './orquestador.js';
import {
  COMBINACIONES_VIDEO, elegirProveedores, formatoDePieza, mediosEncendidos, opcionesMediosDesdeEntorno,
  type Eleccion, type TipoConfig,
} from './medios/index.js';
import { mediosDePieza, soloUuids, type PiezaParaMedios } from './medios/piezas.js';
import { corregirEstilo, textoFinal } from './plan-semanal.js';
import { esquemaPieza, fallosDeEstilo, fallosDePieza, type Pieza } from './piezas.js';
import type { Dependencias } from './tipos.js';

export const CAMBIABLES = ['texto', 'imagen', 'video', 'audio', 'formato', 'red', 'horario'] as const;
export type Cambiable = (typeof CAMBIABLES)[number];
export const MAX_RONDAS = 3;
export const ALERTA_FALLO = 'No se pudieron generar alternativas';

/** HU-12, paso 3 del flujo: qué especialistas corren según lo marcado. */
export const ESPECIALISTAS_DE: Record<Cambiable, string[]> = {
  texto: ['copywriter'],
  imagen: ['director_arte'],
  video: ['productor_video', 'director_arte', 'productor_audio', 'editor_video'],
  audio: ['productor_audio', 'editor_video'],
  // «Formato o red → Estratega y lo que cambie por eso»: el texto y el arte del formato nuevo.
  formato: ['estratega', 'copywriter', 'director_arte', 'productor_video'],
  red: ['estratega', 'copywriter'],
  horario: ['estratega'],
};

/** Lo marcado; vacío o «todo» es todo. */
export function marcados(cambiar: readonly string[]): Set<Cambiable> {
  const validos = cambiar.filter((c): c is Cambiable => (CAMBIABLES as readonly string[]).includes(c));
  return new Set(cambiar.includes('todo') || !validos.length ? CAMBIABLES : validos);
}

export function especialistasPara(m: Set<Cambiable>): string[] {
  return [...new Set([...m].flatMap((c) => ESPECIALISTAS_DE[c]))];
}

/**
 * Lo no marcado se copia de la original, diga lo que diga el Director (HU-12, paso 4). El texto va
 * con sus hashtags; el arte con su modo y referencias; el audio y el montaje siguen al video.
 */
export function copiarNoMarcado(original: Pieza, alt: Pieza, m: Set<Cambiable>): Pieza {
  const r: Pieza = { ...alt };
  if (!m.has('texto')) Object.assign(r, { texto: original.texto, hashtags: original.hashtags, idea: original.idea });
  if (!m.has('imagen') && !m.has('video') && !m.has('formato')) {
    Object.assign(r, { arte: original.arte, modo_fuente: original.modo_fuente, referencias: original.referencias });
  }
  if (!m.has('video') && !m.has('formato')) r.guion = original.guion;
  if (!m.has('video') && !m.has('audio') && !m.has('formato')) Object.assign(r, { audio: original.audio, montaje: original.montaje });
  if (!m.has('formato')) Object.assign(r, { formato: original.formato, combinacion: original.combinacion });
  if (!m.has('red')) Object.assign(r, { red: original.red, redes_extra: original.redes_extra });
  if (!m.has('horario')) Object.assign(r, { fecha: original.fecha, hora: original.hora });
  if (!r.contexto) r.contexto = original.contexto;
  return r;
}

export type QueMedios = 'ninguno' | 'copiar' | 'regenerar' | 'remontar';

/**
 * Qué se hace con los medios de una alternativa: se copian si no se marcó lo visual y la forma no
 * cambió (misma combinación y misma proporción); con solo el audio marcado en un video, se vuelve
 * a montar con los clips de la original (D143).
 */
export function queMedios(original: Pieza, alt: Pieza, m: Set<Cambiable>): QueMedios {
  if (alt.modo_fuente === 'foto_tal_cual') return 'copiar';
  const esVideo = COMBINACIONES_VIDEO.includes(alt.combinacion);
  const esImagen = alt.combinacion === 'texto_imagen' || alt.combinacion === 'texto_carrusel';
  if (!esVideo && !esImagen) return 'ninguno';
  const misma =
    alt.combinacion === original.combinacion &&
    formatoDePieza(alt.formato, alt.arte.formato) === formatoDePieza(original.formato, original.arte.formato);
  if (!misma) return 'regenerar';
  if (esImagen) return m.has('imagen') ? 'regenerar' : 'copiar';
  if (m.has('video')) return 'regenerar';
  return m.has('audio') ? 'remontar' : 'copiar';
}

export type ResultadoRehacer =
  | { estado: 'ok'; ejecucionId: string; feedbackId: string; alternativas: string[]; descartadas: string[] }
  | { estado: 'error'; motivo: string; ejecucionId?: string; feedbackId?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (v: unknown): Record<string, unknown> => {
  if (!v) return {};
  try {
    const o = typeof v === 'string' ? JSON.parse(v) : v;
    return o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

interface FilaOriginal {
  id: string;
  estado: string;
  version: number;
  red: string;
  archivo: string | null;
  etiqueta_ia: boolean;
  foto_base: string | null;
  medios_de: string | null;
  alerta: string | null;
  pieza: Pieza;
}

/** La pieza guardada en la forma del Director (la misma del plan), para mostrarla y para copiar. */
async function leerOriginal(deps: Dependencias, id: string): Promise<FilaOriginal> {
  const { rows } = await deps.db.query(
    `select p.*, c.red,
            to_char(p.programada_para at time zone 'America/Lima', 'YYYY-MM-DD') as fecha,
            to_char(p.programada_para at time zone 'America/Lima', 'HH24:MI') as hora
       from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id where p.id = $1`,
    [id],
  );
  const p = rows[0];
  if (!p) throw new Error('La pieza del feedback no existe.');
  const { cuerpo, hashtags } = separarHashtags(p.texto ?? '');
  const g = json(p.guion_video);
  const hoy = fechaLima(deps.ahora());
  const crudo = {
    fecha: p.fecha ?? hoy,
    hora: p.hora ?? '12:00',
    combinacion: p.combinacion ?? 'texto_imagen',
    red: p.red,
    formato: p.formato,
    redes_extra: Array.isArray(p.redes_extra) ? p.redes_extra : [],
    motivo: p.motivo ?? '',
    contexto: p.contexto ?? null,
    objetivo: p.objetivo ?? 'reservas',
    idea: p.idea ?? (cuerpo.slice(0, 60) || 'Pieza'),
    modo_fuente: p.modo_fuente ?? 'libro_marca',
    referencias: soloUuids(p.referencias),
    texto: cuerpo || p.texto || '',
    hashtags,
    arte: json(p.prompt_imagen),
    guion: json(g.guion),
    audio: json(g.audio),
    montaje: json(g.montaje),
    publicacion: p.manual ? 'paquete' : 'auto',
    alerta: null,
  };
  const r = esquemaPieza.safeParse(crudo);
  if (!r.success) throw new Error(`La pieza original no se puede leer: ${r.error.issues[0]?.message ?? 'formato'}.`);
  return {
    id: p.id, estado: p.estado, version: p.version ?? 1, red: p.red, archivo: p.archivo, etiqueta_ia: p.etiqueta_ia,
    foto_base: p.foto_base, medios_de: p.medios_de, alerta: p.alerta, pieza: r.data,
  };
}

/** Los comentarios de rondas anteriores, de la cadena de versiones (la pieza y sus antecesoras). */
async function comentariosAnteriores(deps: Dependencias, piezaId: string, feedbackId: string) {
  const { rows } = await deps.db.query(
    `with recursive cadena as (
       select id, pieza_padre_id from piezas where id = $1
       union all
       select p.id, p.pieza_padre_id from piezas p join cadena c on p.id = c.pieza_padre_id
     )
     select f.texto, f.cambiar, f.ronda from feedback f
      where f.pieza_id in (select id from cadena) and f.id <> $2 and f.ejecucion_id is not null
      order by f.creado_en`,
    [piezaId, feedbackId],
  );
  return rows as { texto: string; cambiar: string[]; ronda: number }[];
}

const esquemaRespuesta = z.object({
  piezas: z.array(z.record(z.string(), z.unknown())).min(1, 'entrega al menos una alternativa'),
  cambios: z.array(z.string()).default([]),
  preferencia_sugerida: z.string().nullable().optional(),
});

export interface Alternativas {
  piezas: Pieza[];
  cambios: string[];
  preferencia: string | null;
}

/**
 * Valida la respuesta del Director en modo rehacer: N piezas (lo que falte se completa con la
 * original y lo no marcado se copia), y con el texto marcado, textos distintos entre sí.
 */
export function validarAlternativas(jsonDirector: unknown, original: Pieza, m: Set<Cambiable>, n: number): Validacion<Alternativas> {
  const r = esquemaRespuesta.safeParse(jsonDirector);
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`).join('; ') };
  if (r.data.piezas.length < n) return { ok: false, error: `pedí ${n} alternativas y llegaron ${r.data.piezas.length}` };
  const piezas: Pieza[] = [];
  for (const [i, p] of r.data.piezas.slice(0, n).entries()) {
    const v = esquemaPieza.safeParse({ ...original, ...p });
    if (!v.success) {
      return { ok: false, error: v.error.issues.map((x) => `piezas.${i}.${x.path.join('.')}: ${x.message}`).join('; ') };
    }
    piezas.push(copiarNoMarcado(original, v.data, m));
  }
  if (m.has('texto')) {
    const textos = piezas.map((p) => p.texto.trim());
    if (new Set(textos).size < textos.length) return { ok: false, error: 'dos alternativas tienen el mismo texto: hazlas distintas entre sí' };
    if (textos.some((t) => t === original.texto.trim())) return { ok: false, error: 'una alternativa repite el texto de la original' };
  }
  const cambios = piezas.map((_, i) => r.data.cambios[i]?.trim() || 'Alternativa con tu comentario.');
  return { ok: true, valor: { piezas, cambios, preferencia: r.data.preferencia_sugerida?.trim() || null } };
}

function textoFeedback(f: { texto: string; ronda: number; alternativas: number }, o: FilaOriginal, m: Set<Cambiable>, previos: { texto: string; cambiar: string[]; ronda: number }[]) {
  const fijo = CAMBIABLES.filter((c) => !m.has(c));
  return [
    `Pieza original (id ${o.id}, versión ${o.version}): ${JSON.stringify(o.pieza)}`,
    `Comentario del dueño (ronda ${f.ronda} de ${MAX_RONDAS}): «${f.texto}»`,
    `Qué cambiar: ${[...m].join(', ')}.${fijo.length ? ` Se copia igual (no lo cambies): ${fijo.join(', ')}.` : ''}`,
    `Alternativas pedidas: ${f.alternativas}.`,
    previos.length
      ? `Comentarios anteriores sobre esta pieza (respétalos también):\n${previos
          .map((p) => `- Ronda ${p.ronda}: «${p.texto}» (cambiar: ${p.cambiar.join(', ')})`)
          .join('\n')}`
      : 'No hay comentarios anteriores sobre esta pieza.',
  ].join('\n');
}

export async function rehacer(deps: Dependencias): Promise<ResultadoRehacer> {
  const { db } = deps;
  const feedbackId = deps.variables.FEEDBACK_ID ?? '';
  if (!UUID.test(feedbackId)) {
    deps.log.error('rehacer: falta FEEDBACK_ID o no es válido.');
    return { estado: 'error', motivo: 'Falta FEEDBACK_ID o no es válido.' };
  }
  const { rows: fs } = await db.query(
    `update feedback set estado = 'procesando' where id = $1 and estado = 'pendiente'
     returning id, pieza_id, ejecucion_id, texto, cambiar, alternativas, ronda, excluir`,
    [feedbackId],
  );
  const f = fs[0];
  if (!f) {
    const motivo = 'El feedback no existe o ya se procesó.';
    deps.log.error(`rehacer ${feedbackId}: ${motivo}`);
    return { estado: 'error', motivo, feedbackId };
  }
  // HU-14: sin pieza, es un comentario sobre el plan completo.
  if (!f.pieza_id) return rehacerPlan(deps, f);
  let ejecucionId: string = f.ejecucion_id;
  if (!ejecucionId) {
    const { rows } = await db.query(`insert into ejecuciones (tipo, estado) values ('rehacer', 'en_curso') returning id`);
    ejecucionId = rows[0].id;
    await db.query(`update feedback set ejecucion_id = $2 where id = $1`, [feedbackId, ejecucionId]);
  }
  const piezaId: string = f.pieza_id;
  let nombreMarca: string = deps.marca;
  let idea = 'tu pieza';

  try {
    const original = await leerOriginal(deps, piezaId);
    idea = original.pieza.idea.slice(0, 60);
    const m = marcados(f.cambiar ?? []);
    const previos = await comentariosAnteriores(deps, piezaId, feedbackId);
    const detalle = textoFeedback(f, original, m, previos);

    // {{feedback}} del Director (D143): el detalle completo va en el pedido.
    const conFeedback: Dependencias = { ...deps, variables: { ...deps.variables, FEEDBACK: detalle } };
    const { valores, reglas } = await cargarValores(conFeedback);
    nombreMarca = valores.marca;
    const agentes = await cargarAgentes(db, valores);
    const permitidos = especialistasPara(m);

    const pedido = [
      `Modo rehacer. Entrega ${f.alternativas} ${f.alternativas === 1 ? 'alternativa' : 'alternativas'} de la pieza ${original.id}, distintas entre sí.`,
      detalle,
      `Solo puedes llamar a: ${permitidos.join(', ')}.`,
      'Responde solo el JSON {"piezas": [...], "alternativas_de": "<id>", "cambios": ["una frase por alternativa"], "preferencia_sugerida": null}.',
      'Cada pieza usa la forma del plan; los campos que no cambian puedes omitirlos: se copian de la original.',
    ].join('\n');
    const alternativas = await conversarDirector(
      conFeedback, ejecucionId, agentes, pedido,
      (j) => validarAlternativas(j, original.pieza, m, f.alternativas),
      { permitidos, que: 'las alternativas' },
    );

    const { rows: cuentasFilas } = await db.query('select distinct on (red) red, id from cuentas_sociales where activa order by red, id');
    const cuentas = new Map<string, string>(cuentasFilas.map((c) => [c.red, c.id]));
    const opciones = deps.medios ?? opcionesMediosDesdeEntorno();
    const encendidos = await mediosEncendidos(deps, opciones);

    const listas: { pieza: Pieza; cambio: string; medios: QueMedios }[] = [];
    const descartadas: string[] = [];
    for (const [i, alt] of alternativas.piezas.entries()) {
      const nombre = `Alternativa ${i + 1}`;
      if (!cuentas.has(alt.red)) {
        descartadas.push(`${nombre}: la red ${alt.red} no tiene cuenta activa`);
        continue;
      }
      if (!encendidos.video && COMBINACIONES_VIDEO.includes(alt.combinacion) && !COMBINACIONES_VIDEO.includes(original.pieza.combinacion)) {
        descartadas.push(`${nombre}: el video está apagado en Ajustes › Medios`);
        continue;
      }
      const fallos = fallosDePieza(alt);
      if (fallos.length) {
        descartadas.push(`${nombre}: ${fallos.join(' ')}`);
        continue;
      }
      const corregida = await corregirEstilo(conFeedback, ejecucionId, m.has('texto') ? agentes.get('copywriter') : undefined, alt, reglas);
      if (!corregida) {
        descartadas.push(`${nombre}: ${fallosDeEstilo(alt, reglas).join(' ')}`);
        continue;
      }
      listas.push({ pieza: corregida, cambio: alternativas.cambios[i], medios: queMedios(original.pieza, corregida, m) });
    }
    if (!listas.length) throw new Error(`Ninguna alternativa se pudo guardar: ${descartadas.join('; ')}`);

    const ids = await guardarAlternativas(deps, ejecucionId, original, listas, cuentas);
    await generarMedios(deps, original, listas, ids);

    await db.query(
      `update piezas set estado = 'borrador', alerta = case when alerta = $2 then null else alerta end
        where id = $1 and estado = 'rehaciendo'`,
      [piezaId, ALERTA_FALLO],
    );
    await db.query(`update feedback set estado = 'listo' where id = $1`, [feedbackId]);
    await db.query(`update ejecuciones set estado = 'ok', terminada_en = now() where id = $1`, [ejecucionId]);
    if (alternativas.preferencia) await proponerPreferencia(deps, alternativas.preferencia, feedbackId);
    await avisar(
      db,
      'alternativas_listas',
      `${nombreMarca}: llegaron ${ids.length} ${ids.length === 1 ? 'alternativa' : 'alternativas'} de «${idea}»`,
      `/pieza/${piezaId}/alternativas`,
    );
    if (descartadas.length) {
      await avisar(db, 'error', `${nombreMarca}: ${descartadas.length} alternativas no se guardaron. ${descartadas.join('; ')}`, `/registro?ejecucion=${ejecucionId}`);
    }
    deps.log.info(`rehacer ${ejecucionId}: ${ids.length} alternativas de ${piezaId}.`);
    return { estado: 'ok', ejecucionId, feedbackId, alternativas: ids, descartadas };
  } catch (e) {
    const motivo = (e as Error).message;
    deps.log.error(`rehacer ${ejecucionId}: ${motivo}`);
    // HU-12 CA6: la original vuelve a borrador con alerta y llega un aviso.
    await db.query(`update piezas set estado = 'borrador', alerta = $2 where id = $1 and estado = 'rehaciendo'`, [piezaId, ALERTA_FALLO]);
    await db.query(`update feedback set estado = 'error' where id = $1`, [feedbackId]);
    await db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [ejecucionId]);
    await avisar(db, 'error', `${nombreMarca}: no se pudieron generar alternativas de «${idea}». ${motivo}`, `/pieza/${piezaId}`);
    return { estado: 'error', motivo, ejecucionId, feedbackId };
  }
}

async function guardarAlternativas(
  deps: Dependencias,
  ejecucionId: string,
  o: FilaOriginal,
  listas: { pieza: Pieza; cambio: string; medios: QueMedios }[],
  cuentas: Map<string, string>,
  { reemplazar = false }: { reemplazar?: boolean } = {},
): Promise<string[]> {
  const cliente = await deps.db.connect();
  const ids: string[] = [];
  const vacio = (x: Record<string, unknown>) => Object.keys(x).length === 0;
  try {
    await cliente.query('begin');
    for (const { pieza: p, cambio, medios } of listas) {
      const guion = vacio(p.guion) && vacio(p.audio) && vacio(p.montaje) ? null : { guion: p.guion, audio: p.audio, montaje: p.montaje };
      // Copiar: los mismos archivos de la original (o de la pieza a la que ella ya los copiaba).
      const copia = medios === 'copiar' || medios === 'remontar';
      const { rows } = await cliente.query(
        `insert into piezas (ejecucion_id, cuenta_social_id, formato, idea, texto, prompt_imagen, guion_video,
                             estado, programada_para, modo_fuente, referencias, combinacion, redes_extra, motivo,
                             contexto, objetivo, manual, version, pieza_padre_id, vigente, cambio,
                             archivo, etiqueta_ia, foto_base, medios_de)
         values ($1, $2, $3, $4, $5, $6, $7, 'borrador', ($8 || ' ' || $9)::timestamp at time zone 'America/Lima', $10, $11,
                 $12, $13, $14, $15, $16, $17, $18, $19, $25, $20, $21, $22, $23, $24)
         returning id`,
        [
          ejecucionId, cuentas.get(p.red), p.formato, p.idea, textoFinal(p),
          vacio(p.arte) ? null : JSON.stringify(p.arte), guion ? JSON.stringify(guion) : null,
          p.fecha, p.hora, p.modo_fuente, soloUuids(p.referencias), p.combinacion, JSON.stringify(p.redes_extra),
          p.motivo.trim(), p.contexto ? JSON.stringify(p.contexto) : null, p.objetivo, p.publicacion === 'paquete',
          o.version + 1, o.id, cambio.slice(0, 300),
          copia && medios === 'copiar' ? o.archivo : null,
          copia ? o.etiqueta_ia : false,
          copia ? o.foto_base : null,
          copia ? (o.medios_de ?? o.id) : null,
          reemplazar,
        ],
      );
      ids.push(rows[0].id);
    }
    // HU-14 (D144): al rehacer el plan, la versión nueva reemplaza a la original sin elegir.
    if (reemplazar) await cliente.query(`update piezas set estado = 'descartada', vigente = false where id = $1`, [o.id]);
    await cliente.query('commit');
    return ids;
  } catch (e) {
    await cliente.query('rollback').catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }
}

/** Solo lo marcado gasta: imágenes o video nuevos, o el video montado de nuevo con el audio nuevo. */
async function generarMedios(deps: Dependencias, o: FilaOriginal, listas: { pieza: Pieza; medios: QueMedios }[], ids: string[]) {
  const pendientes = listas.map((l, i) => ({ ...l, id: ids[i] })).filter((l) => l.medios === 'regenerar' || l.medios === 'remontar');
  if (!pendientes.length) return;
  const almacen = deps.almacen ?? almacenDesdeEntorno(deps.marca);
  const opciones = deps.medios ?? opcionesMediosDesdeEntorno();
  const elecciones = new Map<TipoConfig, Eleccion>();
  for (const tipo of ['imagen', 'video', 'voz', 'musica'] as const) elecciones.set(tipo, await elegirProveedores(deps, tipo, opciones));

  for (const l of pendientes) {
    const p = l.pieza;
    if (l.medios === 'regenerar') {
      const datos: PiezaParaMedios = {
        id: l.id, formato: p.formato, combinacion: p.combinacion, modo_fuente: p.modo_fuente, referencias: p.referencias,
        arte: p.arte, guion: p.guion, audio: p.audio, montaje: p.montaje,
      };
      await mediosDePieza(deps, almacen, datos, elecciones, opciones);
      continue;
    }
    // Solo el audio: los clips del último montaje de la original, con voces y música nuevas.
    const fuente = o.medios_de ?? o.id;
    const { rows } = await deps.db.query(
      `select edl from montajes where pieza_id = any($1::uuid[]) and estado = 'ok' order by creado_en desc limit 1`,
      [[o.id, fuente]],
    );
    const edl = rows[0]?.edl as Edl | undefined;
    if (!edl) {
      // Sin montaje que reusar (el video estaba apagado): queda con el archivo de la original.
      await deps.db.query(`update piezas set archivo = $2 where id = $1`, [l.id, o.archivo]);
      continue;
    }
    try {
      const clips = [...new Set(edl.pistas_video.map((v) => v.clip))].map((archivo) => ({ archivo }));
      const montado = await montarVideoDePieza(
        deps, almacen, { id: l.id, guion: p.guion, audio: p.audio, montaje: p.montaje }, clips,
        formatoDePieza(p.formato, p.arte.formato), elecciones, opciones,
      );
      await deps.db.query(`update piezas set archivo = $2, alerta = $3 where id = $1`, [l.id, montado.archivo, montado.alerta]);
    } catch (e) {
      await deps.db.query(`update piezas set alerta = $2 where id = $1`, [l.id, `No se pudo montar el video: ${(e as Error).message}`.slice(0, 300)]);
    }
  }
}

/**
 * Una regla general del comentario queda propuesta (apagada) en preferencias_marca, con el
 * comentario de origen; si ya existía, suma una vez (HU-15).
 */
export async function proponerPreferencia(deps: Pick<Dependencias, 'db'>, regla: string, feedbackId: string) {
  const texto = regla.trim().slice(0, 200);
  if (texto.length < 5) return;
  await deps.db.query(
    `insert into preferencias_marca (regla, origen, feedback_ids) values ($1, 'feedback', array[$2::uuid])
     on conflict (lower(btrim(regla))) do update
       set veces = preferencias_marca.veces + 1, actualizada_en = now(),
           feedback_ids = array(select distinct unnest(preferencias_marca.feedback_ids || excluded.feedback_ids))`,
    [texto, feedbackId],
  );
}

// ---------- HU-14: comentar el plan completo (D144) ----------

/** Valida la respuesta del Director al rehacer el plan: una pieza por cada original, en el mismo orden. */
export function validarPlanRehecho(jsonDirector: unknown, originales: Pieza[]): Validacion<Alternativas> {
  const r = esquemaRespuesta.safeParse(jsonDirector);
  if (!r.success) return { ok: false, error: r.error.issues.map((i) => `${i.path.join('.') || '(raíz)'}: ${i.message}`).join('; ') };
  if (r.data.piezas.length !== originales.length) {
    return { ok: false, error: `hay ${originales.length} piezas por rehacer y llegaron ${r.data.piezas.length}: una por cada una, en el mismo orden` };
  }
  const piezas: Pieza[] = [];
  for (const [i, p] of r.data.piezas.entries()) {
    const v = esquemaPieza.safeParse({ ...originales[i], ...p });
    if (!v.success) return { ok: false, error: v.error.issues.map((x) => `piezas.${i}.${x.path.join('.')}: ${x.message}`).join('; ') };
    piezas.push(v.data);
  }
  const cambios = piezas.map((_, i) => r.data.cambios[i]?.trim() || 'Rehecha con tu comentario del plan.');
  return { ok: true, valor: { piezas, cambios, preferencia: r.data.preferencia_sugerida?.trim() || null } };
}

async function rehacerPlan(
  deps: Dependencias,
  f: { id: string; ejecucion_id: string | null; texto: string; excluir: string[] | null },
): Promise<ResultadoRehacer> {
  const { db } = deps;
  const feedbackId = f.id;
  // La ejecución propia la crea el panel (EJECUCION_ID); feedback.ejecucion_id es la del plan.
  let ejecucionId = deps.variables.EJECUCION_ID ?? '';
  if (!UUID.test(ejecucionId)) {
    const { rows } = await db.query(`insert into ejecuciones (tipo, estado) values ('rehacer', 'en_curso') returning id`);
    ejecucionId = rows[0].id;
  }
  let nombreMarca: string = deps.marca;
  let ids: string[] = [];
  try {
    if (!f.ejecucion_id) throw new Error('El comentario no dice de qué plan es.');
    // Las piezas que el panel dejó en «rehaciendo»: las vigentes en borrador del plan, sin las excluidas.
    const { rows } = await db.query(
      `with recursive cadena as (
         select id from piezas where ejecucion_id = $1
         union all
         select p.id from piezas p join cadena c on p.pieza_padre_id = c.id
       )
       select id from piezas where id in (select id from cadena) and vigente and estado = 'rehaciendo'
          and not (id = any($2::uuid[]))
        order by programada_para, creada_en`,
      [f.ejecucion_id, f.excluir ?? []],
    );
    ids = rows.map((r) => r.id);
    if (!ids.length) throw new Error('No hay piezas en borrador para rehacer en este plan.');
    const originales: FilaOriginal[] = [];
    for (const id of ids) originales.push(await leerOriginal(deps, id));

    const detalle = [
      `Comentario del dueño sobre todo el plan: «${f.texto}»`,
      `Rehaz estas ${ids.length} piezas en borrador, una alternativa por pieza y en el mismo orden. Puedes cambiar la combinación, la red, el formato y el horario si el comentario lo pide. Las aprobadas y publicadas no se tocan.`,
      ...originales.map((o, i) => `${i + 1}. (id ${o.id}) ${JSON.stringify(o.pieza)}`),
    ].join('\n');
    const conFeedback: Dependencias = { ...deps, variables: { ...deps.variables, FEEDBACK: detalle } };
    const { valores, reglas } = await cargarValores(conFeedback);
    nombreMarca = valores.marca;
    const agentes = await cargarAgentes(db, valores);
    const pedido = [
      'Modo rehacer del plan completo.',
      detalle,
      'Responde solo el JSON {"piezas": [...], "cambios": ["una frase por pieza"], "preferencia_sugerida": null}.',
      'Cada pieza usa la forma del plan; los campos que no cambian puedes omitirlos: se copian de la original.',
    ].join('\n');
    const rehecho = await conversarDirector(
      conFeedback, ejecucionId, agentes, pedido,
      (j) => validarPlanRehecho(j, originales.map((o) => o.pieza)),
      { que: 'el plan rehecho' },
    );

    const { rows: cuentasFilas } = await db.query('select distinct on (red) red, id from cuentas_sociales where activa order by red, id');
    const cuentas = new Map<string, string>(cuentasFilas.map((c) => [c.red, c.id]));
    const opciones = deps.medios ?? opcionesMediosDesdeEntorno();
    const encendidos = await mediosEncendidos(deps, opciones);
    const todo = marcados([]);
    const nuevas: string[] = [];
    const sinCambio: string[] = [];
    for (const [i, alt] of rehecho.piezas.entries()) {
      const o = originales[i];
      const nombre = `«${o.pieza.idea.slice(0, 60)}»`;
      let motivo: string | null = null;
      if (!cuentas.has(alt.red)) motivo = `la red ${alt.red} no tiene cuenta activa`;
      else if (!encendidos.video && COMBINACIONES_VIDEO.includes(alt.combinacion)) motivo = 'el video está apagado en Ajustes › Medios';
      else if (fallosDePieza(alt).length) motivo = fallosDePieza(alt).join(' ');
      const corregida = motivo ? null : await corregirEstilo(conFeedback, ejecucionId, agentes.get('copywriter'), alt, reglas);
      if (!corregida) {
        sinCambio.push(`${nombre}: ${motivo ?? fallosDeEstilo(alt, reglas).join(' ')}`);
        continue;
      }
      const lista = [{ pieza: corregida, cambio: rehecho.cambios[i], medios: queMedios(o.pieza, corregida, todo) }];
      const [id] = await guardarAlternativas(deps, ejecucionId, o, lista, cuentas, { reemplazar: true });
      await generarMedios(deps, o, lista, [id]);
      nuevas.push(id);
    }
    // Las que no se pudieron rehacer siguen como estaban.
    await db.query(`update piezas set estado = 'borrador' where id = any($1::uuid[]) and estado = 'rehaciendo'`, [ids]);
    if (!nuevas.length) throw new Error(`Ninguna pieza se pudo rehacer: ${sinCambio.join('; ')}`);

    await db.query(`update feedback set estado = 'listo' where id = $1`, [feedbackId]);
    await db.query(`update ejecuciones set estado = 'ok', terminada_en = now() where id = $1`, [ejecucionId]);
    if (rehecho.preferencia) await proponerPreferencia(deps, rehecho.preferencia, feedbackId);
    await avisar(db, 'alternativas_listas', `${nombreMarca}: rehicimos ${nuevas.length} piezas del plan con tu comentario`, '/semana');
    if (sinCambio.length) {
      await avisar(db, 'error', `${nombreMarca}: ${sinCambio.length} piezas quedaron como estaban. ${sinCambio.join('; ')}`, `/registro?ejecucion=${ejecucionId}`);
    }
    deps.log.info(`rehacer ${ejecucionId}: plan ${f.ejecucion_id}, ${nuevas.length} piezas rehechas.`);
    return { estado: 'ok', ejecucionId, feedbackId, alternativas: nuevas, descartadas: sinCambio };
  } catch (e) {
    const motivo = (e as Error).message;
    deps.log.error(`rehacer ${ejecucionId}: ${motivo}`);
    if (ids.length) await db.query(`update piezas set estado = 'borrador' where id = any($1::uuid[]) and estado = 'rehaciendo'`, [ids]);
    await db.query(`update feedback set estado = 'error' where id = $1`, [feedbackId]);
    await db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [ejecucionId]);
    await avisar(db, 'error', `${nombreMarca}: no se pudo rehacer el plan con tu comentario. ${motivo}`, '/semana');
    return { estado: 'error', motivo, ejecucionId, feedbackId };
  }
}
