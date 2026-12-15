// Tarea `metricas` (Paso 7.3, HU-27). Corre cada día a las 6:00.
// Guarda en `metricas` una fila por pieza y día (la fecha de hoy en Lima) para cada pieza publicada
// en los últimos 30 días. Los valores son los acumulados desde que salió.
// - Instagram y Facebook publicadas por API: lee sus insights en Meta.
// - Publicadas a mano (con o sin enlace): se registran sin métricas automáticas (fila en null).
// - Publicadas en modo simulado (D77): métricas simuladas y estables, para probar Resultados en local.
// Si Meta falla con una pieza, sigue con las demás; al final avisa en la campana.

import { avisar } from './avisos.js';
import { fechaLima } from './config.js';
import { ClienteMeta, ErrorMeta, type MetricasMeta } from './meta.js';
import { NOMBRE_RED, nombreMarca, tipoDeMedio } from './publicador.js';
import type { Dependencias } from './tipos.js';

export const DIAS_METRICAS = 30;

export interface OpcionesMetricas {
  meta: ClienteMeta;
  /** IG_TOKEN y FB_PAGE_TOKEN. */
  token: (red: 'instagram' | 'facebook') => string | undefined;
}

export function opcionesMetricasDesdeEntorno(env: NodeJS.ProcessEnv = process.env): OpcionesMetricas {
  return {
    meta: new ClienteMeta(),
    token: (red) => (red === 'instagram' ? env.IG_TOKEN : env.FB_PAGE_TOKEN) || undefined,
  };
}

export interface ResumenMetricas {
  ejecucionId: string;
  fecha: string;
  /** Con métricas de Meta. */
  medidas: string[];
  /** Simuladas (modo local). */
  simuladas: string[];
  /** Registradas sin métricas automáticas (publicadas a mano). */
  sinMetricas: string[];
  errores: { pieza: string; motivo: string }[];
}

const VACIAS: MetricasMeta = {
  alcance: null,
  reproducciones: null,
  guardados: null,
  compartidos: null,
  comentarios: null,
  clics: null,
  mensajes: null,
};

/** Número estable a partir de un texto (para las métricas simuladas). */
function semilla(texto: string): number {
  let h = 2166136261;
  for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 2 ** 32;
}

/** Métricas inventadas pero estables para una pieza simulada: crecen con los días y nunca bajan. */
export function metricasSimuladas(id: string, red: string, video: boolean, dias: number): MetricasMeta {
  const base = 150 + Math.round(semilla(id) * 850);
  const crecer = Math.min(1, 0.55 + 0.15 * Math.max(0, dias));
  const alcance = Math.round(base * crecer);
  const parte = (k: number, sal: string) => Math.round(alcance * k * (0.5 + semilla(id + sal)));
  return {
    alcance,
    reproducciones: video ? Math.round(alcance * 1.4) : null,
    guardados: red === 'instagram' ? parte(0.04, 'g') : null,
    compartidos: parte(0.02, 'c'),
    comentarios: parte(0.015, 'm'),
    clics: red === 'facebook' ? parte(0.03, 'k') : null,
    mensajes: null,
  };
}

interface PiezaPublicada {
  id: string;
  red: string;
  formato: string;
  archivo: string | null;
  id_externo: string | null;
  publicada_en: Date;
}

async function guardar(deps: Dependencias, pieza: string, fecha: string, m: MetricasMeta, pisar: boolean) {
  await deps.db.query(
    `insert into metricas (pieza_id, fecha, alcance, reproducciones, guardados, compartidos, comentarios, clics, mensajes)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     on conflict (pieza_id, fecha) do ${
       pisar
         ? `update set alcance = excluded.alcance, reproducciones = excluded.reproducciones, guardados = excluded.guardados,
              compartidos = excluded.compartidos, comentarios = excluded.comentarios, clics = excluded.clics,
              mensajes = excluded.mensajes`
         : 'nothing'
     }`,
    [pieza, fecha, m.alcance, m.reproducciones, m.guardados, m.compartidos, m.comentarios, m.clics, m.mensajes],
  );
}

export async function recogerMetricas(deps: Dependencias, op: OpcionesMetricas): Promise<ResumenMetricas> {
  const ahora = deps.ahora();
  const fecha = fechaLima(ahora);
  const {
    rows: [ejecucion],
  } = await deps.db.query(`insert into ejecuciones (tipo, estado) values ('metricas', 'en_curso') returning id`);
  const resumen: ResumenMetricas = { ejecucionId: ejecucion.id, fecha, medidas: [], simuladas: [], sinMetricas: [], errores: [] };

  try {
    const { rows } = await deps.db.query<PiezaPublicada>(
      `select p.id, c.red, p.formato, p.archivo, p.id_externo, p.publicada_en
         from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
        where p.estado = 'publicada' and p.publicada_en is not null
          and p.publicada_en > $1::timestamptz - make_interval(days => $2) and p.publicada_en <= $1
        order by p.publicada_en`,
      [ahora, DIAS_METRICAS],
    );
    let tokenVencido = false;
    for (const p of rows) {
      const video = tipoDeMedio(p.archivo) === 'video';
      const red = p.red === 'instagram' || p.red === 'facebook' ? p.red : null;
      if (p.id_externo?.startsWith('simulado-')) {
        const dias = (ahora.getTime() - p.publicada_en.getTime()) / 86_400_000;
        await guardar(deps, p.id, fecha, metricasSimuladas(p.id, p.red, video, dias), true);
        resumen.simuladas.push(p.id);
        continue;
      }
      if (!red || !p.id_externo) {
        await guardar(deps, p.id, fecha, VACIAS, false);
        resumen.sinMetricas.push(p.id);
        continue;
      }
      const token = op.token(red);
      if (!token) {
        resumen.errores.push({ pieza: p.id, motivo: `falta el token de ${NOMBRE_RED[red]}` });
        continue;
      }
      try {
        const m =
          red === 'instagram'
            ? await op.meta.metricasInstagram(p.id_externo, token, { formato: p.formato, video })
            : await op.meta.metricasFacebook(p.id_externo, token, { video });
        await guardar(deps, p.id, fecha, m, true);
        resumen.medidas.push(p.id);
      } catch (e) {
        if (!(e instanceof ErrorMeta)) throw e;
        tokenVencido ||= e.tokenVencido;
        resumen.errores.push({ pieza: p.id, motivo: e.tokenVencido ? `token vencido: ${e.message}` : e.message });
      }
    }

    if (resumen.errores.length) {
      const marca = await nombreMarca(deps);
      const n = resumen.errores.length;
      const motivo = tokenVencido ? 'token vencido' : resumen.errores[0].motivo;
      await avisar(
        deps.db,
        'error',
        `${marca}: no se pudieron leer las métricas de ${n} ${n === 1 ? 'pieza' : 'piezas'} (${motivo})`,
        `/registro?ejecucion=${ejecucion.id}`,
      );
    }
    await deps.db.query(`update ejecuciones set estado = $2, terminada_en = now() where id = $1`, [
      ejecucion.id,
      resumen.errores.length ? 'error' : 'ok',
    ]);
  } catch (e) {
    await deps.db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [ejecucion.id]);
    throw e;
  }

  deps.log.info(
    `metricas ${fecha}: ${resumen.medidas.length} de Meta, ${resumen.simuladas.length} simuladas, ` +
      `${resumen.sinMetricas.length} sin métricas automáticas, ${resumen.errores.length} con error.`,
  );
  for (const e of resumen.errores) deps.log.error(`metricas: ${e.pieza}: ${e.motivo}`);
  return resumen;
}
