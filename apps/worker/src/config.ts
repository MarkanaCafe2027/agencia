// Lee la ficha de marca, las reglas y v_config_agentes, y llena los marcadores {{...}}
// de cada skill. Las tablas de pasos posteriores (reglas_estilo y referencias_marca en
// el Paso 8, voces en el 8, distritos y demás en el 9) se leen solo si ya existen.

import type { Pool } from 'pg';
import { REGLAS_INICIALES, type ReglasEstilo } from '@agencia/estilo';
import { MARCADORES, marcadoresEn, type Marcador } from './marcadores.js';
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

export async function cargarReglasEstilo(db: Pool): Promise<ReglasEstilo> {
  const filas = await filasDe(db, 'reglas_estilo', 500);
  if (!filas.length) return REGLAS_INICIALES;
  const numero = (tipo: string, porDefecto: number) => {
    const f = filas.find((x) => x.tipo === tipo);
    const n = f ? Number(f.valor) : NaN;
    return Number.isFinite(n) ? n : porDefecto;
  };
  return {
    maxEmojis: numero('max_emojis', REGLAS_INICIALES.maxEmojis),
    maxHashtags: numero('max_hashtags', REGLAS_INICIALES.maxHashtags),
    maxExclamaciones: numero('max_exclamaciones', REGLAS_INICIALES.maxExclamaciones),
    frasesProhibidas: filas.filter((x) => x.tipo === 'frase_prohibida').map((x) => String(x.valor)),
  };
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

export async function cargarValores(deps: Dependencias): Promise<{ valores: ValoresMarcadores; reglas: ReglasEstilo }> {
  const { db } = deps;
  const { rows: marcas } = await db.query('select * from marca');
  const marca = marcas[0];
  if (!marca) throw new Error('La tabla marca está vacía: corre 003_marca_<marca>.sql.');
  const r = (marca.reglas ?? {}) as Record<string, any>;

  const { rows: cuentas } = await db.query(
    'select red, handle, publica_auto from cuentas_sociales where activa order by red',
  );
  const reglas = await cargarReglasEstilo(db);

  const { rows: reportes } = await db.query(
    `select p.salida from pasos_ejecucion p join agentes a on a.id = p.agente_id
     where a.clave = 'analista' and p.estado = 'ok' and p.salida is not null
     order by p.actualizado_en desc limit 1`,
  );

  const hoy = fechaLima(deps.ahora());
  const hasta14 = sumarDias(hoy, 14);
  const fechas = (await filasDe(db, 'fechas_clave', 500)).filter((f) => {
    const d = String(f.fecha ?? '');
    return !d || (d >= hoy && d <= hasta14);
  });

  const valores: ValoresMarcadores = {
    marca: marca.nombre,
    ciudad: r.ciudad ?? 'Lima',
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
    referencias_marca: lista(await filasDe(db, 'referencias_marca', 500), ['id', 'nombre', 'categoria', 'origen']),
    voces: lista(await filasDe(db, 'voces'), ['clave', 'descripcion', 'estilo']),
    reporte_analista: reportes[0]?.salida ?? '(sin reporte todavía)',
    semana: `del ${hoy} al ${sumarDias(hoy, 6)}`,
    brief: deps.variables.BRIEF?.trim() || '(sin brief esta semana)',
    distritos: lista(await filasDe(db, 'distritos_objetivo'), ['nombre', 'prioridad', 'notas']),
    fechas: lista(fechas, ['fecha', 'nombre', 'relevancia', 'notas']),
    tendencias: lista(
      (await filasDe(db, 'tendencias', 200)).filter((t) => t.usar !== false),
      ['tema', 'fuente', 'relevancia', 'motivo'],
    ),
    temas_vetados: lista(await filasDe(db, 'temas_vetados'), ['tema']),
    preferencias: lista(await filasDe(db, 'preferencias_marca'), ['texto', 'preferencia', 'regla']),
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
