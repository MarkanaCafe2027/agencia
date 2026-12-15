// Gasto del mes en hora de Lima: modelos (pasos_ejecucion) y medios (medios_generados, Paso 8).
// Lo usan Inicio (HU-03) y Registro (HU-33).

import type pg from "pg";

export interface GastoMes {
  modelos_usd: number;
  medios_usd: number;
  limite_medios_usd: number | null;
}

export const dinero = (v: unknown) => Math.round(Number(v ?? 0) * 100) / 100;

export async function tablaExiste(db: pg.Pool | pg.PoolClient, tabla: string): Promise<boolean> {
  const { rows } = await db.query("select to_regclass($1) is not null as existe", [`public.${tabla}`]);
  return rows[0].existe;
}

const INICIO_MES = `date_trunc('month', ($1::timestamptz at time zone 'America/Lima')) at time zone 'America/Lima'`;

export async function gastoDelMes(db: pg.Pool, ahora: Date = new Date()): Promise<GastoMes> {
  const t = ahora.toISOString();
  const [hayMedios, hayConfig] = await Promise.all([tablaExiste(db, "medios_generados"), tablaExiste(db, "medios_config")]);
  const [modelos, medios, config] = await Promise.all([
    db.query(`select coalesce(sum(costo_usd), 0) as total from pasos_ejecucion where creado_en >= ${INICIO_MES}`, [t]),
    hayMedios
      ? db.query(`select coalesce(sum(costo_usd), 0) as total from medios_generados where creado_en >= ${INICIO_MES}`, [t])
      : null,
    // Un límite por tipo (imagen y video, 005_medios.sql): Inicio muestra la suma (D106).
    hayConfig ? db.query(`select sum(limite_mensual_usd) as limite_mensual_usd from medios_config`) : null,
  ]);
  const limite = config?.rows[0]?.limite_mensual_usd;
  return {
    modelos_usd: dinero(modelos.rows[0].total),
    medios_usd: dinero(medios?.rows[0]?.total),
    limite_medios_usd: limite == null ? null : dinero(limite),
  };
}
