// Voces y música (Pasos 8.3 y 8.4): mismo interruptor, presupuesto, reintentos y respaldo que
// imagen y video (generarMedio). Cada pista queda en medios_generados con su rol y en el bucket de
// la marca, en medios/AAAA/MM/<pieza>/<medio>.wav|mp3.

import type { Almacen } from '../almacen.js';
import { duracion } from '../medios/ffmpeg.js';
import { entornoMedios, type EntornoMedios } from '../medios/http.js';
import type { Eleccion, OpcionesMedios, Proveedor } from '../medios/index.js';
import { costoEstimado, entraEnElLimite, gastoDelMes } from '../medios/presupuesto.js';
import { ErrorMedios, esperarMs, ESPERAS_SATURADO_MS, esSaturado, type DatosProveedor } from '../medios/tipos.js';
import type { Dependencias } from '../tipos.js';
import { elevenlabs } from './elevenlabs.js';
import { chirp3, geminiTts, lyria } from './google.js';
import { musicaSimulada, vozSimulada } from './simulado.js';
import { EXTENSION_AUDIO, type AudioGenerado, type GeneradorMusica, type GeneradorVoz, type PedidoMusica, type PedidoVoz, type Voz } from './tipos.js';

export * from './tipos.js';

const VOZ: Record<string, (p: DatosProveedor, e: EntornoMedios) => GeneradorVoz> = {
  google_tts_gemini: geminiTts,
  google_tts_chirp3: chirp3,
  elevenlabs,
};
const MUSICA: Record<string, (p: DatosProveedor, e: EntornoMedios) => GeneradorMusica> = { vertex_lyria: lyria };

export const CLAVES_AUDIO = [...Object.keys(VOZ), ...Object.keys(MUSICA)];

/** Opciones para pruebas: reemplaza el generador de una clave de proveedores_medios. */
export interface OpcionesAudio {
  voces?: Record<string, GeneradorVoz>;
  musica?: Record<string, GeneradorMusica>;
}

function listo(p: DatosProveedor) {
  if (!p.modelo || /^MODELO_/.test(p.modelo)) {
    throw new ErrorMedios('SIN_ADAPTADOR', `Falta el ID del modelo de ${p.nombre}: cópialo en proveedores_medios.modelo`);
  }
}

export function adaptadorVoz(p: Proveedor, opciones: OpcionesMedios & OpcionesAudio): GeneradorVoz {
  const propio = opciones.voces?.[p.clave];
  if (propio) return propio;
  if (p.clave === 'simulado_voz') return vozSimulada();
  const fabrica = VOZ[p.clave];
  if (!fabrica) throw new ErrorMedios('SIN_ADAPTADOR', `No hay adaptador de voz para ${p.nombre} (${p.clave})`);
  listo(p);
  return fabrica(p, opciones.entorno ?? entornoMedios());
}

export function adaptadorMusica(p: Proveedor, opciones: OpcionesMedios & OpcionesAudio): GeneradorMusica {
  const propio = opciones.musica?.[p.clave];
  if (propio) return propio;
  if (p.clave === 'simulado_musica') return musicaSimulada();
  const fabrica = MUSICA[p.clave];
  if (!fabrica) throw new ErrorMedios('SIN_ADAPTADOR', `No hay adaptador de música para ${p.nombre} (${p.clave})`);
  listo(p);
  return fabrica(p, opciones.entorno ?? entornoMedios());
}

/** Catálogo de voces activas de la marca, por clave, con el proveedor de cada una. */
export async function cargarVoces(db: Dependencias['db']): Promise<Map<string, Voz & { proveedor: Proveedor }>> {
  const { rows } = await db.query(
    `select v.clave, v.voz_id, v.idioma, v.estilo,
            p.id, p.clave as p_clave, p.nombre, p.modelo, p.secreto, p.costo_unidad_usd::float8 as costo
       from voces v join proveedores_medios p on p.id = v.proveedor_id
      where v.activa and p.activo order by v.clave`,
  );
  return new Map(
    rows.map((r) => [
      r.clave,
      {
        clave: r.clave, vozId: r.voz_id, idioma: r.idioma, estilo: r.estilo,
        proveedor: { id: r.id, clave: r.p_clave, nombre: r.nombre, modelo: r.modelo, secreto: r.secreto, costoUnidad: r.costo },
      },
    ]),
  );
}

export interface PistaGuardada {
  medioId: string;
  archivo: string;
  segundos: number;
  costoUsd: number;
}

export type EncargoAudio =
  | { tipo: 'voz'; pedido: PedidoVoz; preferido?: Proveedor }
  | { tipo: 'musica'; pedido: PedidoMusica };

const INTENTOS_POR_PROVEEDOR = 2;

function mesLima(d: Date): [string, string] {
  const [a, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit' }).format(d).split('-');
  return [a, m];
}

/**
 * Una pista de voz o de música. Con la voz, el proveedor de esa voz del catálogo va primero
 * (HU-31 CA2: cambiar la voz con usar_voz cambia su proveedor); después, el principal y el respaldo
 * de medios_config. Presupuesto, dos intentos por proveedor y registro en medios_generados.
 */
export async function generarPista(
  deps: Pick<Dependencias, 'db' | 'ahora' | 'log'>,
  almacen: Almacen,
  eleccion: Eleccion,
  piezaId: string | null,
  encargo: EncargoAudio,
  opciones: OpcionesMedios & OpcionesAudio,
  /** Dónde guardarla; por defecto medios/AAAA/MM/<pieza>/<medio>.<ext>. Las muestras de voz van aparte. */
  rutaDe?: (medioId: string, extension: string) => string,
): Promise<PistaGuardada> {
  const texto = encargo.tipo === 'voz' ? encargo.pedido.texto : encargo.pedido.prompt;
  // En simulado no hay proveedores reales: la voz del catálogo no se intenta.
  const preferido = encargo.tipo === 'voz' && opciones.modo !== 'simulado' ? encargo.preferido : undefined;
  const proveedores = preferido ? [preferido, ...eleccion.proveedores.filter((x) => x.id !== preferido.id)] : eleccion.proveedores;
  let ultimoError = 'no hay proveedores activos';
  for (const p of proveedores) {
    let generar: () => Promise<AudioGenerado>;
    try {
      if (encargo.tipo === 'voz') {
        const g = adaptadorVoz(p, opciones);
        generar = () => g.hablar(encargo.pedido);
      } else {
        const g = adaptadorMusica(p, opciones);
        generar = () => g.componer(encargo.pedido);
      }
    } catch (e) {
      ultimoError = (e as Error).message;
      deps.log.error(`audio: ${p.clave} no está listo: ${ultimoError}`);
      continue;
    }
    const estimado = costoEstimado(p.costoUnidad, encargo.tipo, encargo.tipo === 'voz' ? texto.length : 0);
    const gasto = await gastoDelMes(deps.db, encargo.tipo, deps.ahora());
    if (!entraEnElLimite(gasto, estimado, eleccion.limite)) {
      const nombre = encargo.tipo === 'voz' ? 'voz' : 'música';
      throw new ErrorMedios('LIMITE', `Límite de gasto alcanzado: US$${gasto.toFixed(2)} de US$${eleccion.limite.toFixed(2)} en ${nombre} este mes`);
    }
    // D168: un 429 («demasiados pedidos») no gasta un intento: se espera y se prueba otra vez.
    let saturados = 0;
    for (let intento = 1; intento <= INTENTOS_POR_PROVEEDOR + saturados; intento++) {
      const { rows } = await deps.db.query(
        `insert into medios_generados (pieza_id, proveedor_id, tipo, rol, prompt) values ($1, $2, $3, $3, $4) returning id`,
        [piezaId, p.id, encargo.tipo, texto],
      );
      const medioId: string = rows[0].id;
      try {
        const r = await generar();
        const segundos = await duracion(r.bytes);
        if (!Number.isFinite(segundos) || segundos <= 0) throw new Error('el audio llegó vacío o dañado');
        const [a, m] = mesLima(deps.ahora());
        const archivo = rutaDe ? rutaDe(medioId, EXTENSION_AUDIO[r.mime]) : `medios/${a}/${m}/${piezaId}/${medioId}.${EXTENSION_AUDIO[r.mime]}`;
        await almacen.subir(archivo, r.bytes, r.mime);
        await deps.db.query(
          `update medios_generados set estado = 'ok', archivo = $2, costo_usd = $3, segundos = $4 where id = $1`,
          [medioId, archivo, r.costoUsd, Math.ceil(segundos)],
        );
        return { medioId, archivo, segundos, costoUsd: r.costoUsd };
      } catch (e) {
        ultimoError = `${p.nombre}: ${(e as Error).message}`;
        deps.log.error(`audio: intento ${intento} con ${p.clave} falló: ${(e as Error).message}`);
        await deps.db.query(`update medios_generados set estado = 'error', error = $2, costo_usd = 0 where id = $1`, [medioId, ultimoError.slice(0, 500)]);
        if (esSaturado(e) && saturados < ESPERAS_SATURADO_MS.length) {
          const ms = ESPERAS_SATURADO_MS[saturados++];
          deps.log.info(`audio: ${p.clave} pidió esperar (429); se reintenta en ${ms / 1000} s.`);
          await (opciones.entorno?.esperar ?? esperarMs)(ms);
        }
      }
    }
  }
  throw new ErrorMedios('FALLO', ultimoError);
}
