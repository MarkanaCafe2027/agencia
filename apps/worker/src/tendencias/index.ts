// F4 (HU-18, Paso 9.2): TAREA=tendencias. Lee las cuatro fuentes (una que falla no tumba a las
// otras), el Investigador puntúa cada tema de 1 a 5, marca usar y explica el motivo, y se guardan
// en `tendencias` para la semana del plan. Lo que apagaste o encendiste a mano se respeta.

import { z } from 'zod';
import { avisar } from '../avisos.js';
import { cargarAgentes, cargarValores, fechaLima, semanaDeTendencias } from '../config.js';

export { lunesDe, semanaDeTendencias } from '../config.js';
import { llamarAgente } from '../especialista.js';
import { extraerJson } from '../json.js';
import type { Dependencias } from '../tipos.js';
import { leerClima } from './clima.js';
import { leerGoogleTrends } from './google.js';
import { leerNoticias } from './noticias.js';
import { leerTiktok } from './tiktok.js';
import { ErrorFuente, NOMBRE_FUENTE, recortar, type Candidata, type Distrito, type EntornoFuentes, type EstadoFuente, type Fuente } from './tipos.js';

export * from './tipos.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface OpcionesTendencias {
  entorno?: Partial<EntornoFuentes>;
}

export type ResultadoTendencias =
  | { estado: 'ok'; ejecucionId: string; semana: string; guardadas: number; fuentes: EstadoFuente[] }
  | { estado: 'error'; ejecucionId: string; motivo: string; fuentes: EstadoFuente[] };

const esquemaPuntaje = z.object({
  tendencias: z
    .array(
      z
        .object({
          n: z.coerce.number().int().optional(),
          fuente: z.string().optional(),
          tema: z.string().optional(),
          relevancia: z.coerce.number().int().min(1).max(5).nullable().optional(),
          usar: z.boolean().optional(),
          motivo: z.string().nullable().optional(),
        })
        .catch({}),
    )
    .catch([]),
});

export interface Puntaje {
  relevancia: number | null;
  usar: boolean;
  motivo: string;
}

export const SIN_PUNTAJE: Puntaje = { relevancia: null, usar: false, motivo: 'El Investigador no la puntuó.' };

/** Empareja la respuesta del Investigador con las candidatas: por su número o por fuente y tema. */
export function leerPuntajes(texto: string, candidatas: Candidata[]): Puntaje[] {
  const r = esquemaPuntaje.safeParse(extraerJson(texto));
  const lista = r.success ? r.data.tendencias : [];
  const clave = (fuente: string, tema: string) => `${fuente}|${tema.trim().toLowerCase()}`;
  const porTema = new Map(lista.filter((t) => t.fuente && t.tema).map((t) => [clave(t.fuente!, t.tema!), t]));
  return candidatas.map((c, i) => {
    const t = lista.find((x) => x.n === i + 1) ?? porTema.get(clave(c.fuente, c.tema));
    if (!t || t.relevancia === undefined) return SIN_PUNTAJE;
    const motivo = t.motivo?.trim();
    return { relevancia: t.relevancia ?? null, usar: t.usar === true, motivo: motivo ? recortar(motivo, 300) : 'Sin motivo.' };
  });
}

function entornoDesde(o: OpcionesTendencias, deps: Dependencias): EntornoFuentes {
  return { fetch: globalThis.fetch, env: process.env, ahora: deps.ahora, esperaMs: 5000, ...o.entorno };
}

async function leerFuente(fuente: Fuente, leer: () => Promise<Candidata[]>): Promise<{ estado: EstadoFuente; filas: Candidata[] }> {
  try {
    const filas = await leer();
    return { estado: { fuente, estado: 'ok', filas: filas.length }, filas };
  } catch (e) {
    const mensaje = (e as Error).message;
    if (e instanceof ErrorFuente && mensaje === 'SIN_CLAVE') {
      const variable = fuente === 'tiktok' ? 'APIFY_TOKEN' : 'CLIMA_API_KEY';
      return { estado: { fuente, estado: 'omitida', motivo: `Falta ${variable} en el entorno.` }, filas: [] };
    }
    return { estado: { fuente, estado: 'fallo', error: recortar(mensaje, 300) }, filas: [] };
  }
}

export async function recogerTendencias(deps: Dependencias, opciones: OpcionesTendencias = {}): Promise<ResultadoTendencias> {
  const { db } = deps;
  const entorno = entornoDesde(opciones, deps);
  const semana = semanaDeTendencias(fechaLima(deps.ahora()));
  let ejecucionId = deps.variables.EJECUCION_ID ?? '';
  if (!UUID.test(ejecucionId)) {
    const { rows } = await db.query(`insert into ejecuciones (tipo, estado) values ('tendencias', 'en_curso') returning id`);
    ejecucionId = rows[0].id;
  }
  let fuentes: EstadoFuente[] = [];
  let nombreMarca: string = deps.marca;
  try {
    const { rows: ds } = await db.query(
      `select nombre, latitud::float8 as latitud, longitud::float8 as longitud from distritos_objetivo
        where activo and latitud is not null and longitud is not null order by peso desc, nombre`,
    );
    const distritos = ds as Distrito[];
    const leidas = await Promise.all([
      leerFuente('google_trends', () => leerGoogleTrends(entorno)),
      leerFuente('tiktok', () => leerTiktok(entorno)),
      leerFuente('noticias', () => leerNoticias(entorno)),
      leerFuente('clima', () => leerClima(entorno, distritos)),
    ]);
    fuentes = leidas.map((l) => l.estado);
    const vistas = new Set<string>();
    const candidatas = leidas
      .flatMap((l) => l.filas)
      .filter((c) => {
        const k = `${c.fuente}|${c.tema.trim().toLowerCase()}`;
        return !vistas.has(k) && !!vistas.add(k);
      });
    if (!candidatas.length) throw new Error('Ninguna fuente trajo temas.');

    // El Investigador puntúa (trabajo del domingo de su skill).
    const { valores } = await cargarValores(deps);
    nombreMarca = valores.marca;
    const investigador = (await cargarAgentes(db, valores)).get('investigador');
    let puntajes = candidatas.map(() => SIN_PUNTAJE);
    let sinPuntuar: string | null = null;
    if (!investigador) sinPuntuar = 'el Investigador no está configurado';
    else {
      const tarea = [
        `Trabajo del domingo: puntúa estas ${candidatas.length} tendencias para la semana del ${semana}.`,
        'Responde solo el JSON {"tendencias": [{"n": 1, "fuente": "...", "tema": "...", "relevancia": 1, "usar": false, "motivo": "..."}]}, una por cada número.',
        ...candidatas.map((c, i) => `${i + 1}. [${c.fuente}] ${c.tema}${c.detalle ? ` (${c.detalle})` : ''}`),
      ].join('\n');
      try {
        puntajes = leerPuntajes(await llamarAgente(deps, ejecucionId, investigador, [{ rol: 'user', contenido: tarea }]), candidatas);
        if (puntajes.every((p) => p === SIN_PUNTAJE)) sinPuntuar = 'su respuesta no trae puntajes';
      } catch (e) {
        sinPuntuar = (e as Error).message;
      }
    }

    // Reemplaza lo automático de la semana, salvo lo que ajustaste a mano.
    const cliente = await db.connect();
    let guardadas = 0;
    try {
      await cliente.query('begin');
      await cliente.query(`delete from tendencias where semana = $1 and fuente <> 'manual' and not ajustada`, [semana]);
      for (const [i, c] of candidatas.entries()) {
        const p = puntajes[i];
        const { rowCount } = await cliente.query(
          `insert into tendencias (semana, fuente, tema, detalle, enlace, relevancia, usar, motivo)
           values ($1, $2, $3, $4, $5, $6, $7, $8)
           on conflict (semana, fuente, lower(btrim(tema))) do update
             set detalle = excluded.detalle, enlace = excluded.enlace, relevancia = excluded.relevancia,
                 motivo = excluded.motivo, usar = case when tendencias.ajustada then tendencias.usar else excluded.usar end`,
          [semana, c.fuente, c.tema, c.detalle, c.enlace, p.relevancia, p.usar, p.motivo],
        );
        guardadas += rowCount ?? 0;
      }
      await cliente.query(`update ejecuciones set estado = 'ok', terminada_en = now(), fuentes = $2 where id = $1`, [
        ejecucionId,
        JSON.stringify(fuentes),
      ]);
      await cliente.query('commit');
    } catch (e) {
      await cliente.query('rollback').catch(() => {});
      throw e;
    } finally {
      cliente.release();
    }

    const fallidas = fuentes.filter((f) => f.estado === 'fallo');
    if (fallidas.length) {
      await avisar(
        db,
        'error',
        `${nombreMarca}: ${fallidas.map((f) => `${NOMBRE_FUENTE[f.fuente]} falló`).join(', ')}. Se guardaron las demás fuentes.`,
        '/semana/tendencias',
      );
    }
    if (sinPuntuar) {
      await avisar(db, 'error', `${nombreMarca}: las tendencias quedaron sin puntuar (${recortar(sinPuntuar, 200)}). Revísalas a mano.`, '/semana/tendencias');
    }
    deps.log.info(`tendencias ${ejecucionId}: ${guardadas} temas para la semana del ${semana}.`);
    return { estado: 'ok', ejecucionId, semana, guardadas, fuentes };
  } catch (e) {
    const motivo = (e as Error).message;
    deps.log.error(`tendencias ${ejecucionId}: ${motivo}`);
    await db.query(`update ejecuciones set estado = 'error', terminada_en = now(), fuentes = $2 where id = $1`, [
      ejecucionId,
      JSON.stringify(fuentes),
    ]);
    await avisar(db, 'error', `${nombreMarca}: no se pudieron traer las tendencias. ${motivo}`, '/semana/tendencias');
    return { estado: 'error', ejecucionId, motivo, fuentes };
  }
}
