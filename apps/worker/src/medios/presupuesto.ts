// Control del presupuesto mensual (Paso 8.2, HU-29): antes de cada generación se suma lo gastado
// en el mes (hora de Lima) para ese tipo y se compara con el límite de medios_config.

import type { Pool, PoolClient } from 'pg';

type Consulta = Pick<Pool, 'query'> | Pick<PoolClient, 'query'>;

/** Tipo de medios_config: imagen, video, voz o musica. */
export type TipoConfig = 'imagen' | 'video' | 'voz' | 'musica';

export async function gastoDelMes(db: Consulta, tipo: TipoConfig, ahora: Date): Promise<number> {
  const { rows } = await db.query(
    `select coalesce(sum(costo_usd), 0)::float8 as gasto from medios_generados
      where tipo = $1
        and date_trunc('month', creado_en at time zone 'America/Lima') = date_trunc('month', $2::timestamptz at time zone 'America/Lima')`,
    [tipo, ahora],
  );
  return Number(rows[0].gasto);
}

/**
 * Costo estimado. `cantidad`: segundos en video, caracteres en voz. Imagen y música cobran por
 * unidad (una imagen, una pista). Sin precio cargado, se estima en 0.
 */
export function costoEstimado(costoUnidad: number | null, tipo: TipoConfig, cantidad = 0): number {
  const u = costoUnidad ?? 0;
  return tipo === 'video' || tipo === 'voz' ? u * cantidad : u;
}

/** HU-29 CA2: con US$4.80 gastados de US$5, un video de US$0.50 no entra. */
export function entraEnElLimite(gasto: number, estimado: number, limite: number): boolean {
  return gasto + estimado <= limite + 1e-9;
}
