// Tarea `publicar` (Paso 7.2, HU-24 y aviso de HU-25). Corre cada 5 minutos.
// 1. Avisa en la campana los paquetes manuales cuya hora llegó (una sola vez por pieza).
// 2. Publica, una por una, las piezas aprobadas de Instagram y Facebook cuya hora llegó y cuya
//    cuenta publica sola. Cada pieza se toma con `for update skip locked`: dos publicadores a la
//    vez nunca toman la misma.
// Con PUBLICAR_REAL distinto de "true" hace todo menos llamar a Meta y la marca publicada (simulado).

import type { PoolClient } from 'pg';
import { avisar } from './avisos.js';
import { ClienteMeta, ErrorMeta, type TipoMedio } from './meta.js';
import type { Dependencias } from './tipos.js';

export const REDES_AUTOMATICAS = ['instagram', 'facebook'] as const;
type RedAutomatica = (typeof REDES_AUTOMATICAS)[number];

export const NOMBRE_RED: Record<string, string> = {
  instagram: 'Instagram',
  facebook: 'Facebook',
  tiktok: 'TikTok',
  whatsapp: 'WhatsApp',
  google_business: 'Google Business',
  linkedin: 'LinkedIn',
  web: 'la web',
};

export interface OpcionesPublicar {
  meta: ClienteMeta;
  /** false: simulado (no llama a Meta). */
  real: boolean;
  /** Si la API de Instagram deja marcar contenido hecho con IA (lo revisa D3). Mientras no, false. */
  etiquetaIaPermitida: boolean;
  /** Token de cada red: IG_TOKEN y FB_PAGE_TOKEN. */
  token: (red: RedAutomatica) => string | undefined;
  /** ID de Meta de cada red: IG_USER_ID y FB_PAGE_ID del entorno de la marca (D125). Manda sobre cuentas_sociales.id_cuenta. */
  idCuenta?: (red: RedAutomatica) => string | undefined;
  /** URL pública por 1 hora del archivo de la pieza. */
  urlDe: (archivo: string) => string;
}

export interface ResumenPublicar {
  publicadas: string[];
  errores: string[];
  paquetes: string[];
}

export class ErrorPublicar extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorPublicar';
  }
}

/** Lee la configuración real del entorno del worker. */
export function opcionesDesdeEntorno(env: NodeJS.ProcessEnv = process.env): OpcionesPublicar {
  // Se revisan al arrancar: un ID mal copiado falla antes de tocar ninguna pieza.
  const ids = { instagram: idDeMeta(env.IG_USER_ID, 'IG_USER_ID'), facebook: idDeMeta(env.FB_PAGE_ID, 'FB_PAGE_ID') };
  return {
    meta: new ClienteMeta(),
    real: env.PUBLICAR_REAL === 'true',
    etiquetaIaPermitida: env.META_ETIQUETA_IA === 'true',
    token: (red) => (red === 'instagram' ? env.IG_TOKEN : env.FB_PAGE_TOKEN) || undefined,
    idCuenta: (red) => ids[red],
    urlDe: (archivo) => urlDeArchivo(archivo, env),
  };
}

/** Un ID de Meta son solo dígitos. Vacío = no está; con otra cosa, el worker no arranca a publicar. */
export function idDeMeta(valor: string | undefined, variable: string): string | undefined {
  const v = valor?.trim();
  if (!v) return undefined;
  if (!/^\d{5,25}$/.test(v)) throw new ErrorPublicar(`${variable} debe ser el número de la cuenta en Meta (solo dígitos).`);
  return v;
}

/**
 * Una URL https se usa tal cual (sirve para la prueba real del D4). En local, la del emulador
 * del bucket. En la nube, la URL firmada de 1 hora llega con el Paso 13 (D73).
 */
export function urlDeArchivo(archivo: string, env: NodeJS.ProcessEnv = process.env): string {
  if (/^https:\/\//.test(archivo)) return archivo;
  const ruta = archivo.replace(/^gs:\/\/[^/]+\//, '');
  if (env.STORAGE_EMULATOR_HOST && env.BUCKET) {
    return `${env.STORAGE_EMULATOR_HOST}/storage/v1/b/${env.BUCKET}/o/${encodeURIComponent(ruta)}?alt=media`;
  }
  throw new ErrorPublicar('Todavía no puedo firmar URLs del bucket fuera de local (llega con el Paso 13).');
}

export function tipoDeMedio(archivo: string | null): TipoMedio {
  if (!archivo) return 'texto';
  if (/\.(mp4|mov|m4v)(\?|$)/i.test(archivo)) return 'video';
  return 'imagen';
}

interface PiezaParaPublicar {
  id: string;
  formato: string;
  texto: string | null;
  archivo: string | null;
  etiqueta_ia: boolean;
  red: RedAutomatica;
  id_cuenta: string | null;
}

export async function nombreMarca(deps: Dependencias): Promise<string> {
  const { rows } = await deps.db.query('select nombre from marca limit 1');
  return rows[0]?.nombre ?? deps.marca;
}

/** Paso 1: un aviso por cada paquete manual que ya es hora de publicar. */
async function avisarPaquetes(deps: Dependencias, marca: string): Promise<string[]> {
  const { rows } = await deps.db.query(
    `update piezas p set aviso_paquete_en = $1
       from cuentas_sociales c
      where c.id = p.cuenta_social_id and p.estado = 'aprobada' and p.programada_para <= $1
        and p.aviso_paquete_en is null
        and (not c.publica_auto or p.manual or c.red <> all($2::text[]))
     returning p.id, c.red`,
    [deps.ahora(), REDES_AUTOMATICAS],
  );
  for (const r of rows) {
    await avisar(deps.db, 'paquete_hora', `${marca}: hora de publicar en ${NOMBRE_RED[r.red] ?? r.red}`, `/publicar?pieza=${r.id}`);
  }
  return rows.map((r) => r.id);
}

/** Toma la siguiente pieza para publicar y la deja bloqueada en la transacción de `c`. */
async function tomarPieza(c: PoolClient, ahora: Date, vistas: string[]): Promise<PiezaParaPublicar | null> {
  const { rows } = await c.query(
    `select p.id, p.formato, p.texto, p.archivo, p.etiqueta_ia, c.red, c.id_cuenta
       from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
      where p.estado = 'aprobada' and p.programada_para <= $1 and not p.manual
        and c.publica_auto and c.activa and c.red = any($2::text[]) and p.id <> all($3::uuid[])
      order by p.programada_para, p.id
      limit 1
      for update of p skip locked`,
    [ahora, REDES_AUTOMATICAS, vistas],
  );
  return rows[0] ?? null;
}

async function marcarError(c: PoolClient, marca: string, p: PiezaParaPublicar, motivo: string) {
  await c.query(`update piezas set estado = 'error', error = $2 where id = $1`, [p.id, motivo]);
  await avisar(c, 'error', `${marca}: no se pudo publicar en ${NOMBRE_RED[p.red]} (${motivo})`, `/pieza/${p.id}`);
}

async function pasarAPaquete(c: PoolClient, marca: string, p: PiezaParaPublicar, motivo: string) {
  await c.query(`update piezas set manual = true, aviso_paquete_en = now() where id = $1`, [p.id]);
  await avisar(c, 'paquete_hora', `${marca}: publica a mano en ${NOMBRE_RED[p.red]}. ${motivo}`, `/publicar?pieza=${p.id}`);
}

/** Publica una pieza ya bloqueada. Devuelve qué pasó con ella. */
async function publicarUna(
  c: PoolClient,
  deps: Dependencias,
  op: OpcionesPublicar,
  marca: string,
  p: PiezaParaPublicar,
): Promise<'publicada' | 'error' | 'paquete'> {
  const tipo = tipoDeMedio(p.archivo);
  const texto = p.texto ?? '';

  if (/carrusel/i.test(p.formato)) {
    await pasarAPaquete(c, marca, p, 'Los carruseles se publican a mano por ahora.');
    return 'paquete';
  }
  if (p.etiqueta_ia && !op.etiquetaIaPermitida) {
    await pasarAPaquete(c, marca, p, 'Activa «Información de IA» al publicar.');
    return 'paquete';
  }
  if (p.red === 'instagram' && tipo === 'texto') {
    await marcarError(c, marca, p, 'Instagram necesita una imagen o un video');
    return 'error';
  }

  if (!op.real) {
    await c.query(
      `update piezas set estado = 'publicada', publicada_en = $2, id_externo = $3, enlace = null, error = null where id = $1`,
      [p.id, deps.ahora(), `simulado-${p.id.slice(0, 8)}`],
    );
    deps.log.info(`publicar: ${p.id} en ${p.red} (simulado).`);
    return 'publicada';
  }

  const token = op.token(p.red);
  if (!token) {
    await marcarError(c, marca, p, `falta el token de ${NOMBRE_RED[p.red]}`);
    return 'error';
  }
  const idCuenta = op.idCuenta?.(p.red) || p.id_cuenta;
  if (!idCuenta) {
    const variable = p.red === 'instagram' ? 'IG_USER_ID' : 'FB_PAGE_ID';
    await marcarError(c, marca, p, `la cuenta de ${NOMBRE_RED[p.red]} no tiene su id de Meta (${variable} en el .env de la marca)`);
    return 'error';
  }
  try {
    const url = p.archivo ? op.urlDe(p.archivo) : null;
    const r =
      p.red === 'instagram'
        ? await op.meta.publicarInstagram(idCuenta, token, { formato: p.formato, url: url!, tipo: tipo as 'imagen' | 'video', texto })
        : await op.meta.publicarFacebook(idCuenta, token, { url, tipo, texto });
    await c.query(
      `update piezas set estado = 'publicada', publicada_en = $2, id_externo = $3, enlace = $4, error = null where id = $1`,
      [p.id, deps.ahora(), r.idExterno, r.enlace],
    );
    deps.log.info(`publicar: ${p.id} en ${p.red} → ${r.idExterno}.`);
    return 'publicada';
  } catch (e) {
    if (!(e instanceof ErrorMeta) && !(e instanceof ErrorPublicar)) throw e;
    const motivo = e instanceof ErrorMeta && e.tokenVencido ? `token vencido: ${e.message}` : e.message;
    deps.log.error(`publicar: ${p.id} en ${p.red}: ${motivo}`);
    await marcarError(c, marca, p, motivo);
    return 'error';
  }
}

export async function publicar(deps: Dependencias, op: OpcionesPublicar): Promise<ResumenPublicar> {
  const marca = await nombreMarca(deps);
  const resumen: ResumenPublicar = { publicadas: [], errores: [], paquetes: await avisarPaquetes(deps, marca) };
  const vistas: string[] = [];

  for (;;) {
    const c = await deps.db.connect();
    let pieza: PiezaParaPublicar | null = null;
    try {
      await c.query('begin');
      pieza = await tomarPieza(c, deps.ahora(), vistas);
      if (!pieza) {
        await c.query('commit');
        break;
      }
      vistas.push(pieza.id);
      const r = await publicarUna(c, deps, op, marca, pieza);
      await c.query('commit');
      if (r === 'publicada') resumen.publicadas.push(pieza.id);
      else if (r === 'error') resumen.errores.push(pieza.id);
      else resumen.paquetes.push(pieza.id);
    } catch (e) {
      await c.query('rollback').catch(() => {});
      deps.log.error(`publicar: ${pieza?.id ?? '?'}: ${(e as Error).message}`);
      if (pieza) resumen.errores.push(pieza.id);
      else throw e;
    } finally {
      c.release();
    }
  }
  deps.log.info(
    `publicar: ${resumen.publicadas.length} publicadas, ${resumen.errores.length} con error, ${resumen.paquetes.length} paquetes.`,
  );
  return resumen;
}
