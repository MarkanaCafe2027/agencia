// Lee la ficha de marca, las reglas y v_config_agentes, y llena los marcadores {{...}}
// de cada skill. Las tablas de pasos posteriores (reglas_estilo y referencias_marca en
// el Paso 8, voces en el 8, distritos y demás en el 9) se leen solo si ya existen.

import type { Pool } from 'pg';
import { reglasDesdeFilas, temasDesdeFilas, type ReglasEstilo } from '@agencia/estilo';
import { MARCADORES, marcadoresEn, type Marcador } from './marcadores.js';
import { mediosEncendidos, opcionesMediosDesdeEntorno, textoMedios } from './medios/index.js';
import type { ConfigAgente, Dependencias, ModeloIA } from './tipos.js';

export type ValoresMarcadores = Record<Marcador, string>;

const SIN_DATOS = '(todavía no hay datos)';

/** Fecha AAAA-MM-DD en hora de Lima. */
export function fechaLima(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Lunes (AAAA-MM-DD) de una fecha. */
export function lunesDe(fecha: string): string {
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  return sumarDias(fecha, dia === 0 ? -6 : 1 - dia);
}

/**
 * La semana para la que sirven las tendencias (HU-18): el domingo en la noche ya es la del lunes
 * siguiente; de lunes a sábado, la de esa semana. El plan del lunes lee la misma (CA4).
 */
export const semanaDeTendencias = (hoy: string) => lunesDe(sumarDias(hoy, 1));

async function tablaLegible(db: Pool, tabla: string): Promise<boolean> {
  const { rows } = await db.query(
    `select to_regclass($1) is not null and has_table_privilege(to_regclass($1), 'select') as ok`,
    [`public.${tabla}`],
  );
  return rows[0]?.ok === true;
}

/** Filas de una tabla como JSON, o [] si la tabla todavía no existe. Ignora las inactivas. */
async function filasDe(db: Pool, tabla: string, limite = 100): Promise<Record<string, unknown>[]> {
  if (!(await tablaLegible(db, tabla))) return [];
  // El nombre de la tabla viene de este archivo, nunca de afuera.
  const { rows } = await db.query(`select to_jsonb(t) as fila from ${tabla} t limit ${limite}`);
  return rows
    .map((r) => r.fila as Record<string, unknown>)
    .filter((f) => f.activa !== false && f.activo !== false);
}

function lista(filas: Record<string, unknown>[], campos: string[]): string {
  if (!filas.length) return SIN_DATOS;
  return filas
    .map((f) =>
      '- ' +
      campos
        .filter((c) => f[c] !== null && f[c] !== undefined && f[c] !== '')
        .map((c) => (typeof f[c] === 'object' ? JSON.stringify(f[c]) : String(f[c])))
        .join(' · '),
    )
    .join('\n');
}

/**
 * HU-18 CA4: solo las tendencias marcadas para usar de la semana del plan (la que guardó la corrida
 * del domingo), de la más a la menos relevante, con su enlace para citarlas.
 */
export async function textoTendencias(db: Pool, hoy: string): Promise<string> {
  if (!(await tablaLegible(db, 'tendencias'))) return SIN_DATOS;
  const semana = semanaDeTendencias(hoy);
  const { rows } = await db.query(
    `select tema, fuente, relevancia, motivo, enlace from tendencias
      where semana = $1 and usar order by relevancia desc nulls last, tema limit 30`,
    [semana],
  );
  if (!rows.length) return '(sin tendencias marcadas para esta semana)';
  return lista(rows, ['tema', 'fuente', 'relevancia', 'motivo', 'enlace']);
}

/** reglas_estilo más las palabras de los temas vetados activos (HU-19). */
export async function cargarReglasEstilo(db: Pool): Promise<ReglasEstilo> {
  const reglas = reglasDesdeFilas(await filasDe(db, 'reglas_estilo', 500));
  return { ...reglas, temasVetados: temasDesdeFilas(await filasDe(db, 'temas_vetados', 500)) };
}

/** HU-16: los distritos activos por prioridad. Sin ninguno, la ciudad en general (CA3). */
export async function textoDistritos(db: Pool, ciudad: string): Promise<string> {
  if (!(await tablaLegible(db, 'distritos_objetivo'))) return SIN_DATOS;
  const { rows } = await db.query(
    `select nombre, peso, notas from distritos_objetivo where activo order by peso desc, nombre`,
  );
  if (!rows.length) {
    return `Sin distritos activos: habla de ${ciudad} en general, sin nombrar distritos (el dueño puede agregarlos en Ajustes › Público).`;
  }
  return rows.map((d) => `- ${d.nombre} · prioridad ${d.peso}${d.notas ? ` · ${d.notas}` : ''}`).join('\n');
}

/** HU-17: las fechas clave de los próximos 14 días, con su tipo, distrito e idea base. */
export async function textoFechas(db: Pool, hoy: string): Promise<string> {
  if (!(await tablaLegible(db, 'fechas_clave'))) return SIN_DATOS;
  const { rows } = await db.query(
    `select f.fecha::text as fecha, f.nombre, f.tipo, f.relevancia, f.idea_base, d.nombre as distrito
       from fechas_clave f left join distritos_objetivo d on d.id = f.distrito_id
      where f.fecha between $1::date and $1::date + 14 and (f.distrito_id is null or d.activo)
      order by f.fecha, f.relevancia desc, f.nombre`,
    [hoy],
  );
  if (!rows.length) return '(no hay fechas clave en los próximos 14 días)';
  return rows
    .map((f) =>
      [`- ${f.fecha} · ${f.nombre}`, f.tipo, `relevancia ${f.relevancia}`, f.distrito && `en ${f.distrito}`, f.idea_base]
        .filter(Boolean)
        .join(' · '),
    )
    .join('\n');
}

function productosTexto(productos: unknown): string {
  if (!Array.isArray(productos) || !productos.length) {
    return 'Sin productos cargados. No menciones precios: invita a cotizar.';
  }
  const lineas = productos.map((p: any) => {
    const precio = p.precio === null || p.precio === undefined ? 'precio por cotizar' : `S/ ${p.precio}`;
    return `- ${p.nombre}${p.para ? ` (${p.para})` : ''}: ${precio}`;
  });
  const sinPrecio = productos.some((p: any) => p.precio === null || p.precio === undefined);
  if (sinPrecio) {
    lineas.push('Los precios todavía no están definidos: no escribas precios ni promociones con monto; invita a cotizar.');
  }
  return lineas.join('\n');
}

/** `redes`: solo esas redes en {{redes_activas}} (plan semanal, E3c); sin ella, todas las activas. */
export async function cargarValores(
  deps: Dependencias,
  redes?: string[],
): Promise<{ valores: ValoresMarcadores; reglas: ReglasEstilo }> {
  const { db } = deps;
  const { rows: marcas } = await db.query('select * from marca');
  const marca = marcas[0];
  if (!marca) throw new Error('La tabla marca está vacía: corre 003_marca_<marca>.sql.');
  const r = (marca.reglas ?? {}) as Record<string, any>;

  const { rows: todas } = await db.query(
    'select red, handle, publica_auto from cuentas_sociales where activa order by red',
  );
  const cuentas = redes ? todas.filter((c) => redes.includes(c.red)) : todas;
  const reglas = await cargarReglasEstilo(db);

  const { rows: reportes } = await db.query(
    `select p.salida from pasos_ejecucion p join agentes a on a.id = p.agente_id
     where a.clave = 'analista' and p.estado = 'ok' and p.salida is not null
     order by p.actualizado_en desc limit 1`,
  );

  const hoy = fechaLima(deps.ahora());
  const ciudad: string = r.ciudad ?? 'Lima';

  const valores: ValoresMarcadores = {
    marca: marca.nombre,
    ciudad,
    propuesta: marca.propuesta ?? SIN_DATOS,
    publico: marca.publico ?? SIN_DATOS,
    tono: marca.tono ?? SIN_DATOS,
    productos: productosTexto(marca.productos),
    llamados: Array.isArray(r.llamados) && r.llamados.length ? r.llamados.map((l: string) => `«${l}»`).join(', ') : SIN_DATOS,
    reglas_imagen: Array.isArray(r.imagen) && r.imagen.length ? r.imagen.map((l: string) => `- ${l}`).join('\n') : SIN_DATOS,
    redes_activas: cuentas.length
      ? cuentas
          .map((c) => `- ${c.red} ${c.handle}: ${c.publica_auto ? 'se publica sola' : 'paquete manual'}`)
          .join('\n')
      : '(ninguna red activa)',
    max_emojis: String(reglas.maxEmojis),
    max_hashtags: String(reglas.maxHashtags),
    max_exclamaciones: String(reglas.maxExclamaciones),
    frases_prohibidas: reglas.frasesProhibidas.map((f) => `«${f}»`).join(', ') || '(ninguna)',
    referencias_marca: lista(await filasDe(db, 'referencias_marca', 500), ['id', 'nombre', 'categoria', 'origen', 'nota']),
    medios: textoMedios(await mediosEncendidos(deps, deps.medios ?? opcionesMediosDesdeEntorno())),
    voces: lista(await filasDe(db, 'voces'), ['clave', 'descripcion', 'estilo']),
    reporte_analista: reportes[0]?.salida ?? '(sin reporte todavía)',
    semana: `del ${hoy} al ${sumarDias(hoy, 6)}`,
    brief: deps.variables.BRIEF?.trim() || '(sin brief esta semana)',
    distritos: await textoDistritos(db, ciudad),
    fechas: await textoFechas(db, hoy),
    tendencias: await textoTendencias(db, hoy),
    temas_vetados: lista(await filasDe(db, 'temas_vetados'), ['tema']), // solo los activos (HU-19 CA3)
    preferencias: lista(await filasDe(db, 'preferencias_marca'), ['regla']), // solo las activas, una por línea (HU-15)
    feedback: deps.variables.FEEDBACK?.trim() || '',
  };
  return { valores, reglas };
}

/** Reemplaza cada {{marcador}}. Si falta alguno, lanza un error en vez de dejarlo vacío. */
export function llenarMarcadores(texto: string, valores: Partial<Record<string, string>>): string {
  const faltan = marcadoresEn(texto).filter((m) => !(m in MARCADORES) || valores[m] === undefined);
  if (faltan.length) throw new Error(`No sé llenar estos marcadores: ${faltan.join(', ')}`);
  return texto.replace(/\{\{\s*([^}]*?)\s*\}\}/g, (_, m: string) => valores[m]!);
}

function modeloDe(f: Record<string, any>): ModeloIA {
  return {
    uuid: f.id,
    modelId: f.model_id,
    tipoApi: f.tipo_api,
    rutaApi: f.ruta_api,
    precioInUsdMtok: f.precio_in_usd_mtok === null ? null : Number(f.precio_in_usd_mtok),
    precioOutUsdMtok: f.precio_out_usd_mtok === null ? null : Number(f.precio_out_usd_mtok),
  };
}

/** Configuración de cada agente activo (de v_config_agentes) con su skill ya lleno. */
export async function cargarAgentes(db: Pool, valores: ValoresMarcadores): Promise<Map<string, ConfigAgente>> {
  const { rows } = await db.query('select * from v_config_agentes');
  const { rows: modelos } = await db.query('select * from modelos_ia');
  const porUuid = new Map(modelos.map((m) => [m.id as string, modeloDe(m)]));

  const agentes = new Map<string, ConfigAgente>();
  for (const f of rows) {
    if (!f.skill) throw new Error(`El agente ${f.agente} no tiene skill: corre npm run skills:cargar.`);
    agentes.set(f.agente, {
      agenteId: f.agente_id,
      clave: f.agente,
      rol: f.rol,
      modelo: porUuid.get(f.modelo_uuid)!,
      respaldo: f.respaldo_uuid ? porUuid.get(f.respaldo_uuid)! : null,
      temperatura: Number(f.temperatura),
      maxTokensSalida: f.max_tokens_salida,
      instruccionesExtra: f.instrucciones_extra,
      skill: llenarMarcadores(f.skill, valores),
    });
  }
  return agentes;
}
