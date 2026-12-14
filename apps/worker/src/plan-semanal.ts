// HU-04: TAREA=plan_semanal. Crea la ejecución, corre al Analista y al Director con su
// equipo, revisa el estilo de cada texto y guarda las piezas en borrador.

import { avisar } from './avisos.js';
import { cargarAgentes, cargarValores, fechaLima } from './config.js';
import { llamarAgente } from './especialista.js';
import { extraerJson } from './json.js';
import { ErrorPlan, correrDirector } from './orquestador.js';
import { esquemaCopy, fallosDeEstilo, type Pieza } from './piezas.js';
import type { ConfigAgente, Dependencias } from './tipos.js';
import type { ReglasEstilo } from '@agencia/estilo';

/** Una ejecución en curso por más de esto se considera caída (el trabajo dura 30 min como máximo). */
const MINUTOS_EJECUCION_CAIDA = 45;
export const CORRECCIONES_ESTILO = 2;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ResultadoPlan =
  | { estado: 'omitida'; motivo: string }
  | { estado: 'ok'; ejecucionId: string; piezas: number; descartadas: string[] }
  | { estado: 'error'; ejecucionId: string; motivo: string };

/**
 * Crea la ejecución (o toma la que creó el panel, si llega EJECUCION_ID) y devuelve su id;
 * null si ya hay otro plan_semanal en curso.
 */
async function iniciarEjecucion(deps: Dependencias): Promise<string | null> {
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
    // Generar plan ahora (HU-05): el panel ya creó la ejecución y pasa su id.
    const propia = deps.variables.EJECUCION_ID;
    if (propia && UUID.test(propia)) {
      const { rowCount: valida } = await cliente.query(
        `select 1 from ejecuciones where id = $1 and tipo = 'plan_semanal' and estado = 'en_curso'`,
        [propia],
      );
      if (valida) {
        await cliente.query('commit');
        return propia;
      }
    }
    const { rowCount } = await cliente.query(
      `select 1 from ejecuciones where tipo = 'plan_semanal' and estado = 'en_curso'`,
    );
    if (rowCount) {
      await cliente.query('rollback');
      return null;
    }
    const { rows } = await cliente.query(
      `insert into ejecuciones (tipo, estado) values ('plan_semanal', 'en_curso') returning id`,
    );
    await cliente.query('commit');
    return rows[0].id;
  } catch (e) {
    await cliente.query('rollback').catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }
}

async function correrAnalista(deps: Dependencias, ejecucionId: string, agentes: Map<string, ConfigAgente>) {
  const analista = agentes.get('analista');
  if (!analista) return;
  const { rows } = await deps.db.query(
    `select m.*, p.formato, p.idea, p.publicada_en from metricas m join piezas p on p.id = m.pieza_id
     where m.fecha >= (now() at time zone 'America/Lima')::date - 7 order by m.fecha`,
  );
  if (!rows.length) return;
  await llamarAgente(deps, ejecucionId, analista, [
    { rol: 'user', contenido: `Métricas de la semana pasada (JSON):\n${JSON.stringify(rows)}` },
  ]);
}

/** Devuelve al Copywriter un texto que no cumple las reglas, hasta 2 veces. null si sigue fallando. */
async function corregirEstilo(
  deps: Dependencias,
  ejecucionId: string,
  copywriter: ConfigAgente | undefined,
  pieza: Pieza,
  reglas: ReglasEstilo,
): Promise<Pieza | null> {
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

function textoFinal(p: Pieza): string {
  return p.hashtags.length ? `${p.texto}\n\n${p.hashtags.join(' ')}` : p.texto;
}

const vacio = (o: Record<string, unknown>) => Object.keys(o).length === 0;

async function guardarPiezas(deps: Dependencias, ejecucionId: string, piezas: Pieza[], cuentas: Map<string, string>) {
  const cliente = await deps.db.connect();
  try {
    await cliente.query('begin');
    for (const p of piezas) {
      const guion = vacio(p.guion) && vacio(p.audio) && vacio(p.montaje) ? null : { guion: p.guion, audio: p.audio, montaje: p.montaje };
      await cliente.query(
        `insert into piezas (ejecucion_id, cuenta_social_id, formato, idea, texto, prompt_imagen, guion_video,
                             estado, programada_para)
         values ($1, $2, $3, $4, $5, $6, $7, 'borrador', ($8 || ' ' || $9)::timestamp at time zone 'America/Lima')`,
        [
          ejecucionId,
          cuentas.get(p.red),
          p.formato,
          p.idea,
          textoFinal(p),
          vacio(p.arte) ? null : JSON.stringify(p.arte),
          guion ? JSON.stringify(guion) : null,
          p.fecha,
          p.hora,
        ],
      );
    }
    await cliente.query(`update ejecuciones set estado = 'ok', terminada_en = now() where id = $1`, [ejecucionId]);
    await cliente.query('commit');
  } catch (e) {
    await cliente.query('rollback').catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }
}

export async function planSemanal(deps: Dependencias): Promise<ResultadoPlan> {
  const ejecucionId = await iniciarEjecucion(deps);
  if (!ejecucionId) {
    const motivo = 'Ya hay un plan_semanal en curso: esta ejecución termina sin hacer nada.';
    deps.log.info(motivo);
    return { estado: 'omitida', motivo };
  }
  deps.log.info(`plan_semanal ${ejecucionId}: empieza (${deps.marca}).`);

  let nombreMarca = deps.marca as string;
  try {
    const { rows: cuentasFilas } = await deps.db.query(
      'select distinct on (red) red, id from cuentas_sociales where activa order by red, id',
    );
    if (!cuentasFilas.length) throw new ErrorPlan('No hay cuentas sociales activas: registra al menos una en cuentas_sociales.');
    const cuentas = new Map<string, string>(cuentasFilas.map((c) => [c.red, c.id]));

    const { valores, reglas } = await cargarValores(deps);
    nombreMarca = valores.marca;
    let agentes = await cargarAgentes(deps.db, valores);

    await correrAnalista(deps, ejecucionId, agentes);
    // El reporte del Analista recién hecho entra a {{reporte_analista}}.
    const recargado = await cargarValores(deps);
    agentes = await cargarAgentes(deps.db, recargado.valores);

    const hoy = fechaLima(deps.ahora());
    const pedido =
      `Arma el plan de publicaciones de ${recargado.valores.semana}. ` +
      `Entre 5 y 10 piezas, con fechas de ${hoy} en adelante y como máximo 7 días después.`;
    const plan = await correrDirector(deps, ejecucionId, agentes, pedido, hoy);

    const listas: Pieza[] = [];
    const descartadas: string[] = [];
    for (const pieza of plan.piezas) {
      if (!cuentas.has(pieza.red)) {
        descartadas.push(`«${pieza.idea}»: la red ${pieza.red} no tiene cuenta activa`);
        continue;
      }
      const corregida = await corregirEstilo(deps, ejecucionId, agentes.get('copywriter'), pieza, reglas);
      if (corregida) listas.push(corregida);
      else descartadas.push(`«${pieza.idea}»: ${fallosDeEstilo(pieza, reglas).join(' ')}`);
    }
    if (!listas.length) throw new ErrorPlan(`Ninguna pieza cumplió las reglas: ${descartadas.join('; ')}`);

    await guardarPiezas(deps, ejecucionId, listas, cuentas);
    await avisar(
      deps.db,
      'plan_listo',
      `${nombreMarca}: tu plan de la semana está listo, ${listas.length} piezas por revisar`,
      '/semana',
    );
    if (descartadas.length) {
      await avisar(
        deps.db,
        'error',
        `${nombreMarca}: ${descartadas.length} piezas del plan no se guardaron. ${descartadas.join('; ')}`,
        `/registro?ejecucion=${ejecucionId}`,
      );
    }
    deps.log.info(`plan_semanal ${ejecucionId}: ok, ${listas.length} piezas.`);
    return { estado: 'ok', ejecucionId, piezas: listas.length, descartadas };
  } catch (e) {
    const motivo = (e as Error).message;
    deps.log.error(`plan_semanal ${ejecucionId}: error: ${motivo}`);
    await deps.db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [ejecucionId]);
    await avisar(deps.db, 'error', `${nombreMarca}: el plan semanal falló. ${motivo}`, `/registro?ejecucion=${ejecucionId}`);
    return { estado: 'error', ejecucionId, motivo };
  }
}
