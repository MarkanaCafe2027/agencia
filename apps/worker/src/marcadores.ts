// Marcadores {{...}} que el worker sabe llenar en los SKILL.md (skills/<clave>/SKILL.md).
// Si un skill usa un marcador que no está aquí, la prueba test/skills.test.ts falla.
// config.ts (C1b) llena cada uno desde la fuente indicada.

export const MARCADORES = {
  marca: 'marca.nombre',
  ciudad: 'marca.reglas.ciudad',
  propuesta: 'marca.propuesta',
  publico: 'marca.publico',
  tono: 'marca.tono',
  productos: 'marca.productos (menú y precios; sin precios, se invita a cotizar)',
  llamados: 'marca.reglas.llamados',
  reglas_imagen: 'marca.reglas.imagen',
  redes_activas: 'cuentas_sociales activas y si cada una se publica sola o en paquete',
  max_emojis: 'reglas_estilo',
  max_hashtags: 'reglas_estilo',
  max_exclamaciones: 'reglas_estilo',
  frases_prohibidas: 'reglas_estilo',
  referencias_marca: 'referencias_marca (ID y descripción)',
  medios: 'medios_config: qué tipos de medio están encendidos (HU-29)',
  voces: 'voces (clave, descripción y estilo)',
  reporte_analista: 'último reporte del Analista',
  semana: 'fechas de la semana',
  brief: 'brief del lunes',
  distritos: 'distritos_objetivo activos (Paso 9)',
  fechas: 'fechas_clave de los próximos 14 días (Paso 9)',
  tendencias: 'tendencias marcadas para usar (Paso 9)',
  temas_vetados: 'temas_vetados activos (Paso 9)',
  preferencias: 'preferencias_marca activas (Paso 9)',
  feedback: 'solo al rehacer: pieza original y comentarios (Paso 9)',
} as const;

export type Marcador = keyof typeof MARCADORES;

/** Devuelve los marcadores {{...}} que aparecen en un texto, sin repetir. */
export function marcadoresEn(texto: string): string[] {
  return [...new Set([...texto.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)].map((m) => m[1]))];
}
