// Generador de medios (Paso 8.2): elige el proveedor según MEDIOS_MODO y medios_config, controla
// el presupuesto, reintenta y pasa al respaldo, y guarda lo generado en el bucket de la marca.

import type { Almacen } from '../almacen.js';
import type { Dependencias } from '../tipos.js';
import { crearAdaptador } from './adaptadores.js';
import { entornoMedios, type EntornoMedios } from './http.js';
import { costoEstimado, entraEnElLimite, gastoDelMes, type TipoConfig } from './presupuesto.js';
import { generadorSimulado } from './simulado.js';
import { ErrorMedios, esperarMs, ESPERAS_SATURADO_MS, esSaturado, esTiempoAgotado, EXTENSION, type FormatoMedio, type GeneradorMedios, type PedidoMedio, type TipoMedio } from './tipos.js';

export * from './tipos.js';
export type { TipoConfig } from './presupuesto.js';

export interface OpcionesMedios {
  /** simulado: siempre el proveedor de prueba (8.1). real: lo que diga medios_config. */
  modo: 'simulado' | 'real';
  /** Para pruebas: reemplaza el adaptador de una clave de proveedores_medios. */
  generadores?: Record<string, GeneradorMedios>;
  /** Para pruebas: fetch, variables y esperas de los adaptadores reales. */
  entorno?: EntornoMedios;
}

export function opcionesMediosDesdeEntorno(env: NodeJS.ProcessEnv = process.env): OpcionesMedios {
  return { modo: env.MEDIOS_MODO === 'simulado' ? 'simulado' : 'real' };
}

/**
 * En la nube nunca se simula (8.1, paso 3). El plan habla de K_SERVICE (Cloud Run Services);
 * el worker corre como Cloud Run Job, que define CLOUD_RUN_JOB, así que se miran las dos (D105).
 */
export function comprobarModoMedios(env: NodeJS.ProcessEnv = process.env): void {
  if (env.MEDIOS_MODO === 'simulado' && (env.K_SERVICE || env.CLOUD_RUN_JOB)) {
    throw new ErrorMedios('SIMULADO_EN_LA_NUBE', 'MEDIOS_MODO=simulado no se permite en Cloud Run: quita la variable o pon el modo real.');
  }
}

/**
 * Qué tipos de medio están encendidos (HU-29). En modo simulado, todos: en local se prueba todo
 * sin costo. Sin la tabla medios_config (antes del Paso 8), ninguno.
 */
export async function mediosEncendidos(deps: Pick<Dependencias, 'db'>, opciones: OpcionesMedios): Promise<Record<TipoConfig, boolean>> {
  if (opciones.modo === 'simulado') return { imagen: true, video: true, voz: true, musica: true };
  const { rows } = await deps.db.query(
    `select tipo, habilitado from medios_config`,
  ).catch(() => ({ rows: [] as { tipo: string; habilitado: boolean }[] }));
  const de = (t: TipoConfig) => rows.some((r) => r.tipo === t && r.habilitado === true);
  return { imagen: de('imagen'), video: de('video'), voz: de('voz'), musica: de('musica') };
}

/** Las combinaciones que necesitan video (HU-29 CA3: con el video apagado no se proponen). */
export const COMBINACIONES_VIDEO = ['texto_video', 'solo_video'];

/** Texto del marcador {{medios}} para el Director. */
export function textoMedios(e: Partial<Record<TipoConfig, boolean>>): string {
  const lineas = [
    `- imagen: ${e.imagen ? 'encendida' : 'apagada (las piezas con imagen van con foto_tal_cual)'}`,
    `- video: ${e.video ? 'encendido' : 'apagado (no propongas texto_video ni solo_video)'}`,
  ];
  // Voz y música solo importan si hay video (E3a).
  if (e.video) {
    lineas.push(`- voz: ${e.voz ? 'encendida' : 'apagada (los videos van sin locución: solo música y texto en pantalla)'}`);
    lineas.push(`- música: ${e.musica ? 'encendida' : 'apagada (los videos van sin música)'}`);
  }
  return lineas.join('\n');
}

export interface Proveedor {
  id: string;
  clave: string;
  nombre: string;
  modelo: string;
  secreto: string | null;
  costoUnidad: number | null;
}

export interface Eleccion {
  habilitado: boolean;
  limite: number;
  /** El principal y, si hay, el respaldo. */
  proveedores: Proveedor[];
}

const PROVEEDOR = `id, clave, nombre, modelo, secreto, costo_unidad_usd::float8 as "costoUnidad"`;

export async function elegirProveedores(deps: Pick<Dependencias, 'db'>, tipo: TipoConfig, opciones: OpcionesMedios): Promise<Eleccion> {
  const { rows: config } = await deps.db.query(
    `select proveedor_id, respaldo_id, habilitado, limite_mensual_usd::float8 as limite from medios_config where tipo = $1`,
    [tipo],
  );
  const c = config[0];
  const limite = c ? Number(c.limite) : 10;
  if (opciones.modo === 'simulado') {
    const { rows } = await deps.db.query(`select ${PROVEEDOR} from proveedores_medios where clave = $1`, [`simulado_${tipo}`]);
    return { habilitado: true, limite, proveedores: rows };
  }
  if (!c || !c.habilitado) return { habilitado: false, limite, proveedores: [] };
  const { rows } = await deps.db.query(
    `select ${PROVEEDOR} from proveedores_medios where id = any($1) and activo order by (id = $2) desc`,
    [[c.proveedor_id, c.respaldo_id].filter(Boolean), c.proveedor_id],
  );
  return { habilitado: true, limite, proveedores: rows };
}

/** El simulado, o el adaptador real de la clave (vertex, flux, kling, runway). */
function adaptador(p: Proveedor, opciones: OpcionesMedios): GeneradorMedios {
  const propio = opciones.generadores?.[p.clave];
  if (propio) return propio;
  if (p.clave.startsWith('simulado_')) return generadorSimulado();
  return crearAdaptador(p, opciones.entorno ?? entornoMedios());
}

export interface Encargo {
  piezaId: string;
  pedido: PedidoMedio;
  /** IDs de referencias_marca usados (se guardan en medios_generados). */
  referencias: string[];
}

export interface Guardado {
  medioId: string;
  archivo: string;
  mime: string;
  costoUsd: number;
}

const INTENTOS_POR_PROVEEDOR = 2;

function mesLima(d: Date): [string, string] {
  const [a, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit' }).format(d).split('-');
  return [a, m];
}

/**
 * Genera un medio: control de presupuesto, dos intentos con el principal y, si falla, dos con el
 * respaldo. Cada intento queda en medios_generados (ok o error). Lo bueno se sube al bucket en
 * medios/AAAA/MM/<pieza>/<medio>.<ext>.
 */
export async function generarMedio(
  deps: Pick<Dependencias, 'db' | 'ahora' | 'log'>,
  almacen: Almacen,
  eleccion: Eleccion,
  encargo: Encargo,
  opciones: OpcionesMedios,
): Promise<Guardado> {
  const { pedido } = encargo;
  let ultimoError = 'no hay proveedores activos';
  for (const p of eleccion.proveedores) {
    let generador: GeneradorMedios;
    try {
      generador = adaptador(p, opciones);
    } catch (e) {
      ultimoError = (e as Error).message;
      deps.log.error(`medios: ${p.clave} no está listo: ${ultimoError}`);
      continue;
    }
    // Se estima con los segundos que el proveedor cobra (Kling y Runway, de a 5 o 10).
    const segundos = pedido.tipo === 'video' && pedido.segundos != null ? (generador.segundosCobrados?.(pedido.segundos) ?? pedido.segundos) : pedido.segundos;
    const estimado = costoEstimado(p.costoUnidad, pedido.tipo, segundos);
    const gasto = await gastoDelMes(deps.db, pedido.tipo, deps.ahora());
    if (!entraEnElLimite(gasto, estimado, eleccion.limite)) {
      throw new ErrorMedios(
        'LIMITE',
        `Límite de gasto alcanzado: US$${gasto.toFixed(2)} de US$${eleccion.limite.toFixed(2)} en ${pedido.tipo} este mes`,
      );
    }
    // D168: un 429 («demasiados pedidos») no gasta un intento: se espera y se prueba otra vez.
    let saturados = 0;
    for (let intento = 1; intento <= INTENTOS_POR_PROVEEDOR + saturados; intento++) {
      const { rows } = await deps.db.query(
        `insert into medios_generados (pieza_id, proveedor_id, tipo, rol, prompt, formato, segundos, referencias)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
        [
          encargo.piezaId, p.id, pedido.tipo, pedido.tipo === 'video' ? 'clip' : 'imagen', pedido.prompt, pedido.formato,
          pedido.tipo === 'video' ? pedido.segundos ?? null : null, encargo.referencias,
        ],
      );
      const medioId: string = rows[0].id;
      try {
        const r = await generador.generar(pedido);
        const ext = EXTENSION[r.mime];
        if (!ext) throw new Error(`el proveedor devolvió un tipo de archivo inesperado (${r.mime})`);
        const [a, m] = mesLima(deps.ahora());
        const archivo = `medios/${a}/${m}/${encargo.piezaId}/${medioId}.${ext}`;
        await almacen.subir(archivo, r.bytes, r.mime);
        await deps.db.query(`update medios_generados set estado = 'ok', archivo = $2, costo_usd = $3 where id = $1`, [medioId, archivo, r.costoUsd]);
        return { medioId, archivo, mime: r.mime, costoUsd: r.costoUsd };
      } catch (e) {
        ultimoError = `${p.nombre}: ${(e as Error).message}`;
        deps.log.error(`medios: intento ${intento} con ${p.clave} falló: ${(e as Error).message}`);
        await deps.db.query(`update medios_generados set estado = 'error', error = $2, costo_usd = 0 where id = $1`, [medioId, ultimoError.slice(0, 500)]);
        if (esSaturado(e) && saturados < ESPERAS_SATURADO_MS.length) {
          const ms = ESPERAS_SATURADO_MS[saturados++];
          deps.log.info(`medios: ${p.clave} pidió esperar (429); se reintenta en ${ms / 1000} s.`);
          await (opciones.entorno?.esperar ?? esperarMs)(ms);
        } else if (esTiempoAgotado(e)) {
          // D176: sin reintento con el mismo proveedor; pasa al respaldo.
          deps.log.info(`medios: ${p.clave} no terminó a tiempo; se pasa al siguiente proveedor sin reintentar.`);
          break;
        }
      }
    }
  }
  throw new ErrorMedios('FALLO', ultimoError);
}

export function formatoDePieza(formatoPieza: string, formatoArte: unknown): FormatoMedio {
  if (formatoArte === '4:5' || formatoArte === '9:16' || formatoArte === '1:1') return formatoArte;
  return ['historia', 'reel', 'video', 'estado'].includes(formatoPieza) ? '9:16' : '4:5';
}
