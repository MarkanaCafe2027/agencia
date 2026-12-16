// HU-04: TAREA=plan_semanal. Crea la ejecución, corre al Analista y al Director con su
// equipo, revisa el estilo de cada texto y guarda las piezas en borrador.
// J1 (D161), en 3 etapas: (1) el Director entrega el esqueleto con el Investigador y el Estratega;
// (2) el worker arma cada pieza con sus especialistas y (3) el Director la revisa. Cada pieza se
// guarda y genera sus medios apenas está lista. Si Cloud Run reintenta, el plan reanuda.

import { correrAnalista, proponerPreferencias } from './analista.js';
import { avisar } from './avisos.js';
import { cargarAgentes, cargarValores, fechaLima } from './config.js';
import { llamarAgente } from './especialista.js';
import { extraerJson } from './json.js';
import { ErrorPlan, correrDirector } from './orquestador.js';
import { COMBINACIONES_VIDEO, mediosEncendidos, opcionesMediosDesdeEntorno } from './medios/index.js';
import { avisarMedios, prepararMedios, soloUuids, type ResultadoMedios } from './medios/piezas.js';
import { armarPieza } from './plan-por-piezas.js';
import {
  esquemaCopy, esquemaEsqueleto, esquemaFicha, fallosDeEstilo, fallosDeFicha,
  type Esqueleto, type FechaObligatoria, type Ficha, type Pieza,
} from './piezas.js';
import type { ConfigAgente, Dependencias } from './tipos.js';
import type { ReglasEstilo } from '@agencia/estilo';

/** Una ejecución en curso por más de esto se considera caída (el trabajo dura 90 min como máximo, D160). */
const MINUTOS_EJECUCION_CAIDA = 100;
export const CORRECCIONES_ESTILO = 2;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RedSugerida {
  red: string;
  handle: string;
  publica_auto: boolean;
  sugerida: boolean;
  motivo: string;
}

/** E3c (D139): la sugerencia de redes de la base, con la hora del worker. */
export async function redesSugeridas(db: { query: Dependencias['db']['query'] }, ahora: Date): Promise<RedSugerida[]> {
  return (await db.query('select * from redes_sugeridas($1)', [ahora])).rows;
}

/** Las redes de un plan sin elección del dueño: las sugeridas o, si no hay ninguna, todas las activas. */
export function redesPorDefecto(filas: RedSugerida[]): string[] {
  const sugeridas = filas.filter((f) => f.sugerida).map((f) => f.red);
  return sugeridas.length ? sugeridas : filas.map((f) => f.red);
}

export type ResultadoPlan =
  | { estado: 'omitida'; motivo: string }
  | { estado: 'ok'; ejecucionId: string; piezas: number; descartadas: string[]; conMedios: number }
  | { estado: 'error'; ejecucionId: string; motivo: string };

/**
 * Crea la ejecución (o toma la que creó el panel, si llega EJECUCION_ID) y devuelve su id;
 * null si ya hay otro plan_semanal en curso.
 */
async function iniciarEjecucion(deps: Dependencias): Promise<{ id: string; redes: string[]; sugerencia: RedSugerida[] } | null> {
  const cliente = await deps.db.connect();
  try {
    await cliente.query('begin');
    await cliente.query(`select pg_advisory_xact_lock(hashtext('plan_semanal'))`);
    await cliente.query(
      `update ejecuciones set estado = 'error', terminada_en = now()
       where tipo = 'plan_semanal' and estado = 'en_curso'
         and iniciada_en < now() - make_interval(mins => $1)`,
      [MINUTOS_EJECUCION_CAIDA],
    );
    const sugerencia = await redesSugeridas(cliente, deps.ahora());
    // Generar plan ahora (HU-05): el panel ya creó la ejecución y pasa su id.
    const propia = deps.variables.EJECUCION_ID;
    if (propia && UUID.test(propia)) {
      const { rows: valida } = await cliente.query(
        `select redes from ejecuciones where id = $1 and tipo = 'plan_semanal' and estado = 'en_curso'`,
        [propia],
      );
      if (valida.length) {
        // E3c: las redes que eligió el dueño; si la ejecución no las trae, las sugeridas.
        let redes: string[] | null = valida[0].redes;
        if (!redes?.length) {
          redes = redesPorDefecto(sugerencia);
          await cliente.query(`update ejecuciones set redes = $2 where id = $1`, [propia, redes]);
        }
        await cliente.query('commit');
        return { id: propia, redes, sugerencia };
      }
    }
    const { rows: enCurso } = await cliente.query(
      `select id, redes from ejecuciones where tipo = 'plan_semanal' and estado = 'en_curso' order by iniciada_en desc limit 1`,
    );
    // J1: un reintento de Cloud Run (intento 1 o más) retoma el plan que dejó a medias el intento anterior.
    if (enCurso.length && Number(deps.variables.CLOUD_RUN_TASK_ATTEMPT) > 0) {
      await cliente.query('commit');
      return { id: enCurso[0].id, redes: enCurso[0].redes?.length ? enCurso[0].redes : redesPorDefecto(sugerencia), sugerencia };
    }
    if (enCurso.length) {
      await cliente.query('rollback');
      return null;
    }
    // El plan automático (sin nadie que elija) usa las redes sugeridas.
    const redes = redesPorDefecto(sugerencia);
    const { rows } = await cliente.query(
      `insert into ejecuciones (tipo, estado, redes) values ('plan_semanal', 'en_curso', $1) returning id`,
      [redes],
    );
    await cliente.query('commit');
    return { id: rows[0].id, redes, sugerencia };
  } catch (e) {
    await cliente.query('rollback').catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }
}

/**
 * HU-07: una ficha del esqueleto a la que le falta algo (motivo, contexto o la foto tal cual) vuelve
 * una vez al Estratega con los problemas. Devuelve la ficha corregida, o los fallos si no se pudo.
 */
export async function corregirFicha(
  deps: Dependencias,
  ejecucionId: string,
  estratega: ConfigAgente | undefined,
  ficha: Ficha,
): Promise<{ ficha: Ficha } | { fallos: string[] }> {
  const fallos = fallosDeFicha(ficha);
  if (!fallos.length) return { ficha };
  if (!estratega) return { fallos };
  const tarea = [
    'Esta pieza no se puede armar así. Corrígela y devuelve solo la pieza completa en JSON, con los mismos campos.',
    `Problemas: ${fallos.join(' ')}`,
    `Pieza: ${JSON.stringify(ficha)}`,
  ].join('\n');
  try {
    const json = extraerJson(await llamarAgente(deps, ejecucionId, estratega, [{ rol: 'user', contenido: tarea }])) as any;
    const r = esquemaFicha.safeParse(json && typeof json === 'object' && 'pieza' in json ? json.pieza : json);
    if (r.success) {
      const corregida = { ...r.data, encargo: r.data.encargo || ficha.encargo };
      const quedan = fallosDeFicha(corregida);
      return quedan.length ? { fallos: quedan } : { ficha: corregida };
    }
  } catch {
    // Cuenta como el intento.
  }
  return { fallos };
}

/** HU-17 CA3: las fechas de relevancia 5 que caen en la semana del plan (hoy y 6 días más). */
export async function fechasObligatorias(deps: Dependencias, hoy: string): Promise<FechaObligatoria[]> {
  const { rows: existe } = await deps.db.query(`select to_regclass('public.fechas_clave') is not null as ok`);
  if (!existe[0].ok) return [];
  const { rows } = await deps.db.query(
    `select f.fecha::text as fecha, f.nombre
       from fechas_clave f left join distritos_objetivo d on d.id = f.distrito_id
      where f.relevancia = 5 and f.fecha between $1::date and $1::date + 6 and (f.distrito_id is null or d.activo)
      order by f.fecha, f.nombre`,
    [hoy],
  );
  return rows;
}

/** Devuelve al Copywriter un texto que no cumple las reglas, hasta 2 veces. null si sigue fallando. */
export async function corregirEstilo<T extends Pick<Pieza, 'red' | 'texto' | 'hashtags'>>(
  deps: Dependencias,
  ejecucionId: string,
  copywriter: ConfigAgente | undefined,
  pieza: T,
  reglas: ReglasEstilo,
): Promise<T | null> {
  let actual = pieza;
  let fallos = fallosDeEstilo(actual, reglas);
  for (let i = 0; i < CORRECCIONES_ESTILO && fallos.length && copywriter; i++) {
    const tarea = [
      'Corrige este texto para que cumpla las reglas de estilo. Cambia solo lo necesario.',
      `Red: ${actual.red}. Problemas: ${fallos.join(' ')}`,
      `Texto: ${actual.texto}`,
      `Hashtags: ${actual.hashtags.join(' ')}`,
    ].join('\n');
    try {
      const r = esquemaCopy.safeParse(extraerJson(await llamarAgente(deps, ejecucionId, copywriter, [{ rol: 'user', contenido: tarea }])));
      if (r.success) actual = { ...actual, texto: r.data.texto, hashtags: r.data.hashtags };
    } catch {
      // Cuenta como intento fallido.
    }
    fallos = fallosDeEstilo(actual, reglas);
  }
  return fallos.length ? null : actual;
}

export function textoFinal(p: Pick<Pieza, 'texto' | 'hashtags'>): string {
  return p.hashtags.length ? `${p.texto}\n\n${p.hashtags.join(' ')}` : p.texto;
}

const vacio = (o: Record<string, unknown>) => Object.keys(o).length === 0;

/** Guarda una pieza en borrador con su número en el esqueleto. null si ese número ya estaba guardado. */
async function guardarPieza(deps: Dependencias, ejecucionId: string, p: Pieza, cuentaId: string, orden: number): Promise<string | null> {
  const guion = vacio(p.guion) && vacio(p.audio) && vacio(p.montaje) ? null : { guion: p.guion, audio: p.audio, montaje: p.montaje };
  const { rows } = await deps.db.query(
    `insert into piezas (ejecucion_id, cuenta_social_id, formato, idea, texto, prompt_imagen, guion_video,
                         estado, programada_para, modo_fuente, referencias,
                         combinacion, redes_extra, motivo, contexto, objetivo, orden_plan, alerta)
     values ($1, $2, $3, $4, $5, $6, $7, 'borrador', ($8 || ' ' || $9)::timestamp at time zone 'America/Lima', $10, $11,
             $12, $13, $14, $15, $16, $17, $18)
     on conflict (ejecucion_id, orden_plan) where orden_plan is not null do nothing
     returning id`,
    [
      ejecucionId,
      cuentaId,
      p.formato,
      p.idea,
      textoFinal(p),
      vacio(p.arte) ? null : JSON.stringify(p.arte),
      guion ? JSON.stringify(guion) : null,
      p.fecha,
      p.hora,
      p.modo_fuente,
      soloUuids(p.referencias),
      p.combinacion,
      JSON.stringify(p.redes_extra),
      p.motivo.trim(),
      p.contexto ? JSON.stringify(p.contexto) : null,
      p.objetivo,
      orden,
      p.alerta ?? null,
    ],
  );
  return rows[0]?.id ?? null;
}

/**
 * D167: lo que el dueño escribió al generar el plan, para el pedido del Director. Las reglas de
 * la marca mandan: si el comentario pide algo que las rompe (precios, promociones con monto,
 * testimonios inventados), el Director no lo hace.
 */
export function textoComentarioDueno(comentario: unknown): string {
  const t = typeof comentario === 'string' ? comentario.trim() : '';
  if (!t) return '';
  return (
    ` El dueño escribió lo que espera de este plan: «${t}». Tenlo en cuenta al elegir las piezas y al escribir cada encargo,` +
    ' siempre dentro de las reglas de la marca: si pide algo que las rompe, no lo hagas.'
  );
}

/** Etapa 1: el esqueleto guardado (si el plan reanuda) o uno nuevo del Director, que queda guardado. */
async function esqueletoDelPlan(
  deps: Dependencias,
  ejecucionId: string,
  redes: string[],
  sugerencia: RedSugerida[],
  video: boolean,
): Promise<{ esqueleto: Esqueleto; reanuda: boolean }> {
  const { rows } = await deps.db.query(`select esqueleto, comentario from ejecuciones where id = $1`, [ejecucionId]);
  const guardado = esquemaEsqueleto.safeParse(rows[0]?.esqueleto);
  if (rows[0]?.esqueleto && guardado.success) return { esqueleto: guardado.data, reanuda: true };

  const analista = (await cargarAgentes(deps.db, (await cargarValores(deps, redes)).valores)).get('analista');
  await correrAnalista(deps, ejecucionId, analista);
  // HU-15: con los comentarios de 4 semanas propone preferencias (quedan apagadas hasta que las actives).
  await proponerPreferencias(deps, ejecucionId, analista);
  // El reporte del Analista recién hecho entra a {{reporte_analista}}.
  const recargado = await cargarValores(deps, redes);
  const agentes = await cargarAgentes(deps.db, recargado.valores);

  const hoy = fechaLima(deps.ahora());
  const obligatorias = await fechasObligatorias(deps, hoy);
  const pedido =
    `Arma el esqueleto del plan de publicaciones de ${recargado.valores.semana}. ` +
    `Entre 5 y 10 piezas, con fechas de ${hoy} en adelante y como máximo 7 días después. ` +
    `Esta semana solo para estas redes: ${textoRedes(redes, sugerencia)}.` +
    (obligatorias.length
      ? ` Estas fechas de relevancia 5 necesitan al menos una pieza con la fecha en su contexto: ${obligatorias
          .map((f) => `${f.nombre} (${f.fecha})`)
          .join(', ')}.`
      : '') +
    textoComentarioDueno(rows[0]?.comentario) +
    ' No escribas textos, prompts ni guiones: cada pieza lleva un "encargo" y el worker se lo pide a los especialistas.';
  const esqueleto = await correrDirector(deps, ejecucionId, agentes, pedido, hoy, { fechas: obligatorias, video });
  await deps.db.query(`update ejecuciones set esqueleto = $2 where id = $1`, [ejecucionId, JSON.stringify(esqueleto)]);
  return { esqueleto, reanuda: false };
}

export async function planSemanal(deps: Dependencias): Promise<ResultadoPlan> {
  const inicio = await iniciarEjecucion(deps);
  if (!inicio) {
    const motivo = 'Ya hay un plan_semanal en curso: esta ejecución termina sin hacer nada.';
    deps.log.info(motivo);
    return { estado: 'omitida', motivo };
  }
  const { id: ejecucionId, redes, sugerencia } = inicio;
  deps.log.info(`plan_semanal ${ejecucionId}: empieza (${deps.marca}), redes: ${redes.join(', ')}.`);

  let nombreMarca = deps.marca as string;
  try {
    const { rows: cuentasFilas } = await deps.db.query(
      'select distinct on (red) red, id from cuentas_sociales where activa order by red, id',
    );
    if (!cuentasFilas.length) throw new ErrorPlan('No hay cuentas sociales activas: registra al menos una en cuentas_sociales.');
    // E3c: solo las redes de este plan.
    const cuentas = new Map<string, string>(cuentasFilas.filter((c) => redes.includes(c.red)).map((c) => [c.red, c.id]));
    if (!cuentas.size) throw new ErrorPlan(`Ninguna de las redes elegidas (${redes.join(', ')}) tiene cuenta activa.`);

    const { valores } = await cargarValores(deps, redes);
    nombreMarca = valores.marca;
    const encendidos = await mediosEncendidos(deps, deps.medios ?? opcionesMediosDesdeEntorno());

    // Etapa 1: el esqueleto.
    const { esqueleto, reanuda } = await esqueletoDelPlan(deps, ejecucionId, redes, sugerencia, encendidos.video);
    const { valores: finales, reglas } = await cargarValores(deps, redes);
    const agentes = await cargarAgentes(deps.db, finales);
    const { rows: hechas } = await deps.db.query(
      `select orden_plan from piezas where ejecucion_id = $1 and orden_plan is not null`,
      [ejecucionId],
    );
    const yaGuardadas = new Set<number>(hechas.map((h) => h.orden_plan));
    if (reanuda) deps.log.info(`plan_semanal ${ejecucionId}: reanuda con ${yaGuardadas.size} piezas ya guardadas.`);

    // Etapas 2 y 3, pieza por pieza: cada una se guarda y genera sus medios apenas está lista.
    const ctx = { semana: esqueleto.semana, total: esqueleto.piezas.length, agentes };
    const generarMedios = await prepararMedios(deps);
    const medios: ResultadoMedios[] = [];
    const descartadas: string[] = [];
    let nuevas = 0;
    for (const [i, original] of esqueleto.piezas.entries()) {
      const orden = i + 1;
      if (yaGuardadas.has(orden)) continue;
      const nombre = `«${original.idea}»`;
      try {
        if (!cuentas.has(original.red)) {
          descartadas.push(
            cuentasFilas.some((c) => c.red === original.red)
              ? `${nombre}: la red ${original.red} no está entre las elegidas para este plan`
              : `${nombre}: la red ${original.red} no tiene cuenta activa`,
          );
          continue;
        }
        // HU-29 CA3: con el video apagado, ninguna pieza de video entra al plan.
        if (!encendidos.video && COMBINACIONES_VIDEO.includes(original.combinacion)) {
          descartadas.push(`${nombre}: el video está apagado en Ajustes › Medios`);
          continue;
        }
        // HU-07: si a la ficha le falta algo, vuelve una vez al Estratega.
        const revisada = await corregirFicha(deps, ejecucionId, agentes.get('estratega'), original);
        if ('fallos' in revisada) {
          descartadas.push(`${nombre}: ${revisada.fallos.join(' ')}`);
          continue;
        }
        const ficha = revisada.ficha;
        if (!cuentas.has(ficha.red)) {
          descartadas.push(`${nombre}: el Estratega la pasó a ${ficha.red}, que no está en este plan`);
          continue;
        }
        if (!encendidos.video && COMBINACIONES_VIDEO.includes(ficha.combinacion)) {
          descartadas.push(`${nombre}: el Estratega la pasó a video, que está apagado en Ajustes › Medios`);
          continue;
        }
        const armada = await armarPieza(deps, ejecucionId, ctx, orden, ficha);
        if (!armada.ok) {
          descartadas.push(`${nombre}: ${armada.fallos.join(' ')}`);
          continue;
        }
        const corregida = await corregirEstilo(deps, ejecucionId, agentes.get('copywriter'), armada.pieza, reglas);
        if (!corregida) {
          descartadas.push(`${nombre}: ${fallosDeEstilo(armada.pieza, reglas).join(' ')}`);
          continue;
        }
        const id = await guardarPieza(deps, ejecucionId, corregida, cuentas.get(corregida.red)!, orden);
        if (!id) continue; // otro intento ya la guardó
        nuevas++;
        // Paso 8.2: imagen o video de la pieza. Un fallo deja la pieza con alerta, no tumba el plan.
        const m = await generarMedios({
          id, formato: corregida.formato, combinacion: corregida.combinacion, modo_fuente: corregida.modo_fuente,
          referencias: corregida.referencias, arte: corregida.arte, guion: corregida.guion, audio: corregida.audio, montaje: corregida.montaje,
        });
        medios.push(m);
        // La alerta de la revisión del Director no se pierde con la de los medios.
        if (corregida.alerta) {
          await deps.db.query(
            `update piezas set alerta = left(case when alerta is null or alerta = $2 then $2 else $2 || ' · ' || alerta end, 600) where id = $1`,
            [id, corregida.alerta],
          );
        }
      } catch (e) {
        // Una pieza que falla no tumba el plan.
        deps.log.error(`plan_semanal ${ejecucionId}: la pieza ${orden} falló: ${(e as Error).message}`);
        descartadas.push(`${nombre}: ${(e as Error).message}`);
      }
    }

    const { rows: total } = await deps.db.query(`select count(*)::int as n from piezas where ejecucion_id = $1`, [ejecucionId]);
    const piezas = total[0].n as number;
    if (!piezas) throw new ErrorPlan(`Ninguna pieza cumplió las reglas: ${descartadas.join('; ')}`);
    await deps.db.query(`update ejecuciones set estado = 'ok', terminada_en = now() where id = $1`, [ejecucionId]);

    await avisarMedios(deps, medios, nombreMarca);
    await avisar(deps.db, 'plan_listo', `${nombreMarca}: tu plan de la semana está listo, ${piezas} piezas por revisar`, '/semana');
    if (descartadas.length) {
      await avisar(
        deps.db,
        'error',
        `${nombreMarca}: ${descartadas.length} piezas del plan no se guardaron. ${descartadas.join('; ')}`,
        `/registro?ejecucion=${ejecucionId}`,
      );
    }
    deps.log.info(`plan_semanal ${ejecucionId}: ok, ${piezas} piezas (${nuevas} en este intento).`);
    return { estado: 'ok', ejecucionId, piezas, descartadas, conMedios: medios.filter((m) => m.estado === 'ok').length };
  } catch (e) {
    const motivo = (e as Error).message;
    deps.log.error(`plan_semanal ${ejecucionId}: error: ${motivo}`);
    await deps.db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [ejecucionId]);
    await avisar(deps.db, 'error', `${nombreMarca}: el plan semanal falló. ${motivo}`, `/registro?ejecucion=${ejecucionId}`);
    return { estado: 'error', ejecucionId, motivo };
  }
}

/** «instagram (motivo), facebook (motivo)» para el pedido al Director. */
function textoRedes(redes: string[], sugerencia: RedSugerida[]): string {
  return redes
    .map((r) => {
      const s = sugerencia.find((f) => f.red === r);
      return s ? `${r} (${s.sugerida ? 'sugerida' : 'elegida por el dueño'}: ${s.motivo})` : r;
    })
    .join(', ');
}
