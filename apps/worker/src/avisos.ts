// HU-26: los avisos se guardan en la tabla avisos de la marca; el panel los muestra en su campana.

import type { Pool, PoolClient } from 'pg';

export type TipoAviso = 'plan_listo' | 'alternativas_listas' | 'paquete_hora' | 'error' | 'limite_gasto' | 'pieza_lista';

export async function avisar(db: Pick<Pool, 'query'> | Pick<PoolClient, 'query'>, tipo: TipoAviso, mensaje: string, enlace: string | null = null) {
  await db.query('insert into avisos (tipo, mensaje, enlace) values ($1, $2, $3)', [tipo, mensaje, enlace]);
}
