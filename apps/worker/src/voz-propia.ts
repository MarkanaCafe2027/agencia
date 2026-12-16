// D172: «Grabar mi voz». El dueño graba cada línea del guion de un video y el editor la monta en
// lugar de la voz hecha con IA. Con «Grabo yo las voces» (marca.voces_propias) el plan no genera
// voces con IA: el video sale con música y este aviso.

import type { VozEntrada } from './editor/edl.js';

export const AVISO_FALTA_VOZ = 'Falta grabar tu voz: abre la pieza y usa «Grabar mi voz».';

/** Una línea del guion, como la devuelve lineasDeVoz. */
export interface LineaGuion {
  texto: string;
  desde_s?: number;
}

export interface Grabacion {
  linea: number;
  archivo: string;
}

interface Consulta {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
}

/** ¿El dueño graba las voces? Si la columna todavía no existe (antes de 024), no. */
export async function usaVozPropia(db: Consulta): Promise<boolean> {
  try {
    const { rows } = await db.query(`select voces_propias from marca limit 1`);
    return rows[0]?.voces_propias === true;
  } catch (e) {
    if ((e as { code?: string }).code === '42703') return false;
    throw e;
  }
}

/** Las líneas del guion que todavía no tienen grabación, por su posición (desde 0). */
export function lineasSinGrabar(lineas: LineaGuion[], grabaciones: Grabacion[]): number[] {
  const hechas = new Set(grabaciones.map((g) => g.linea));
  return lineas.map((_, i) => i).filter((i) => !hechas.has(i));
}

/**
 * Las pistas de voz del montaje con las grabaciones del dueño, en el orden del guion. El texto
 * (para los subtítulos) y el momento en que empieza salen de la línea del guion.
 */
export function vocesDeGrabaciones(lineas: LineaGuion[], grabaciones: Grabacion[], segundos: Map<string, number>): VozEntrada[] {
  return [...grabaciones]
    .filter((g) => g.linea >= 0 && g.linea < lineas.length)
    .sort((a, b) => a.linea - b.linea)
    .map((g) => ({
      archivo: g.archivo,
      segundos: segundos.get(g.archivo) ?? 0,
      texto: lineas[g.linea].texto,
      desde_s: lineas[g.linea].desde_s,
      voz: 'propia',
    }));
}
