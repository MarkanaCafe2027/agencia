// HU-25: paquetes para publicar a mano. Un paquete es una pieza aprobada que el publicador no
// publica solo: su cuenta no publica sola (TikTok, WhatsApp, Google Business, LinkedIn), se pasó
// a paquete (manual), o es un carrusel (D76). Pantalla Publicar: hoy y los próximos 7 días, con los
// vencidos arriba (D81).

import { separarHashtags } from "@agencia/estilo";
import type pg from "pg";
import { extensionDe, esVideo } from "./archivos";
import { ErrorApi } from "./errores";
import { esFecha, fechaLima, sumarDias } from "./hora";
import type { Marca } from "./marcas";

/** Redes que publica el worker por API (igual que REDES_AUTOMATICAS del publicador). */
export const REDES_AUTOMATICAS = ["instagram", "facebook"];
export const DIAS_PUBLICAR = 7;

/** Condición SQL de paquete; `p` es piezas y `c` cuentas_sociales. $redes = REDES_AUTOMATICAS. */
export function condicionPaquete(redes: string): string {
  return `p.estado = 'aprobada' and (not c.publica_auto or p.manual or c.red <> all(${redes}::text[]) or p.formato ilike '%carrusel%')`;
}

export interface Paquete {
  id: string;
  red: string;
  handle: string;
  formato: string;
  programada_para: string;
  vencido: boolean;
  /** Texto con hashtags; en Google Business, sin hashtags. */
  texto: string;
  archivo: string | null;
  es_video: boolean;
  nombre_archivo: string | null;
  motivo: string;
}

/** markana_AAAAMMDD_HHMM_red.ext, con la hora de Lima. */
export function nombreArchivo(marca: Marca, hora: Date, red: string, archivo: string): string {
  const local = new Date(hora.getTime() - 5 * 3600_000).toISOString(); // Lima, UTC-5 sin horario de verano
  const fecha = local.slice(0, 10).replaceAll("-", "");
  const hhmm = local.slice(11, 16).replace(":", "");
  return `${marca}_${fecha}_${hhmm}_${red}.${extensionDe(archivo)}`;
}

/** Lo que copia «Copiar texto»: texto y hashtags juntos; Google Business, sin hashtags. */
export function textoParaCopiar(texto: string | null, red: string): string {
  const t = (texto ?? "").trim();
  if (red !== "google_business") return t;
  return separarHashtags(t).cuerpo.trim();
}

function motivo(r: { publica_auto: boolean; manual: boolean; red: string; formato: string }): string {
  if (!r.publica_auto || !REDES_AUTOMATICAS.includes(r.red)) return "Esta red se publica a mano.";
  if (/carrusel/i.test(r.formato)) return "Los carruseles se publican a mano por ahora.";
  return "Pasada a paquete.";
}

export interface RangoPaquetes {
  desde: string;
  hasta: string;
}

/** desde y hasta (AAAA-MM-DD, Lima). Por defecto, hoy y 7 días más. Como mucho 31 días. */
export function rangoPaquetes(params: URLSearchParams, ahora: Date): RangoPaquetes {
  const hoy = fechaLima(ahora);
  const desde = params.get("desde") ?? hoy;
  const invalido = () => new ErrorApi(400, "RANGO_INVALIDO", "desde y hasta son fechas AAAA-MM-DD, en orden y con 31 días como máximo.");
  if (!esFecha(desde)) throw invalido();
  const hasta = params.get("hasta") ?? sumarDias(desde, DIAS_PUBLICAR);
  if (!esFecha(hasta) || hasta < desde || sumarDias(desde, 31) < hasta) throw invalido();
  return { desde, hasta };
}

/** Paquetes del rango (días completos de Lima) más todos los vencidos sin publicar, vencidos primero. */
export async function listarPaquetes(db: pg.Pool, marca: Marca, rango: RangoPaquetes, ahora: Date = new Date()): Promise<Paquete[]> {
  const { rows } = await db.query(
    `select p.id, p.formato, p.texto, p.archivo, p.programada_para, p.manual, c.red, c.handle, c.publica_auto
       from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
      where ${condicionPaquete("$4")} and p.programada_para is not null
        and (p.programada_para <= $1
             or (p.programada_para >= ($2::date::timestamp at time zone 'America/Lima')
                 and p.programada_para < (($3::date + 1)::timestamp at time zone 'America/Lima')))
      order by (p.programada_para <= $1) desc, p.programada_para, p.id`,
    [ahora, rango.desde, rango.hasta, REDES_AUTOMATICAS],
  );
  return rows.map((r) => ({
    id: r.id,
    red: r.red,
    handle: r.handle,
    formato: r.formato,
    programada_para: r.programada_para.toISOString(),
    vencido: r.programada_para.getTime() <= ahora.getTime(),
    texto: textoParaCopiar(r.texto, r.red),
    archivo: r.archivo,
    es_video: esVideo(r.archivo),
    nombre_archivo: r.archivo ? nombreArchivo(marca, r.programada_para, r.red, r.archivo) : null,
    motivo: motivo(r),
  }));
}

/** El paquete de una pieza, para su descarga. 404 si no es un paquete o no tiene archivo. */
export async function paqueteParaDescarga(db: pg.Pool, marca: Marca, id: string): Promise<{ archivo: string; nombre: string }> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ErrorApi(404, "PAQUETE_NO_EXISTE", "Ese paquete no existe.");
  const { rows } = await db.query(
    `select p.archivo, p.programada_para, c.red
       from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id
      where p.id = $1 and ${condicionPaquete("$2")}`,
    [id, REDES_AUTOMATICAS],
  );
  const r = rows[0];
  if (!r) throw new ErrorApi(404, "PAQUETE_NO_EXISTE", "Ese paquete no existe o ya se publicó.");
  if (!r.archivo) throw new ErrorApi(404, "ARCHIVO_NO_EXISTE", "Este paquete todavía no tiene imagen ni video.");
  return { archivo: r.archivo, nombre: nombreArchivo(marca, r.programada_para ?? new Date(), r.red, r.archivo) };
}
