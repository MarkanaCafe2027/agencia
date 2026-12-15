// URLs firmadas para leer archivos del bucket (HU-23: vencen a los 15 minutos, CA4). En local el
// emulador de GCS no firma (plan, 2.3): la URL es una ruta del panel con un HMAC de la marca, la
// ruta y el vencimiento, como la de subida (D119). En la nube se usa la misma ruta: el panel lee
// el bucket con su cuenta de servicio y todo pasa por IAP (D148, en lugar de la V4 de D137).

import { createHmac, timingSafeEqual } from "node:crypto";
import { rutaSegura } from "./archivos";
import { ErrorApi } from "./errores";
import type { Marca } from "./marcas";

export const MINUTOS_URL_LECTURA = 15;

/** Clave de firma de la marca para un propósito: sale de su clave de base, así no se cruzan (D119). */
export function claveFirma(marca: Marca, proposito: string): Buffer {
  const secreto = process.env[`DB_PASS_PANEL_${marca.toUpperCase()}`];
  if (!secreto) throw new ErrorApi(500, "SIN_CLAVE", `Falta DB_PASS_PANEL_${marca.toUpperCase()}.`);
  return createHmac("sha256", secreto).update(proposito).digest();
}

function firmar(marca: Marca, ruta: string, expira: number): string {
  return createHmac("sha256", claveFirma(marca, "lectura-archivos")).update(`${marca}|${ruta}|${expira}`).digest("hex");
}

/** URL de lectura de un archivo del bucket de la marca, válida 15 minutos. */
export function urlFirmada(marca: Marca, ruta: string, ahora = Date.now()): string {
  const r = rutaSegura(ruta);
  const expira = ahora + MINUTOS_URL_LECTURA * 60_000;
  const q = new URLSearchParams({ ruta: r, expira: String(expira), firma: firmar(marca, r, expira) });
  return `/api/${marca}/archivos?${q}`;
}

/** Comprueba la firma y el vencimiento; devuelve la ruta y cuántos segundos le quedan. */
export function verificarUrl(marca: Marca, url: URL, ahora = Date.now()): { ruta: string; segundos: number } {
  const p = url.searchParams;
  const ruta = p.get("ruta") ?? "";
  const expira = Number(p.get("expira"));
  const firma = p.get("firma") ?? "";
  if (!ruta || !Number.isInteger(expira)) throw new ErrorApi(403, "FIRMA_INVALIDA", "El enlace del archivo no es válido.");
  const esperada = Buffer.from(firmar(marca, ruta, expira), "hex");
  const recibida = Buffer.from(/^[0-9a-f]{64}$/.test(firma) ? firma : "", "hex");
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) {
    throw new ErrorApi(403, "FIRMA_INVALIDA", "El enlace del archivo no es válido.");
  }
  if (ahora > expira) throw new ErrorApi(403, "URL_VENCIDA", "El enlace del archivo venció. Vuelve a abrir la pieza.");
  return { ruta: rutaSegura(ruta), segundos: Math.max(0, Math.floor((expira - ahora) / 1000)) };
}
