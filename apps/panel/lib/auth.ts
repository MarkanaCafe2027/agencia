// HU-01: solo la cuenta del dueño entra al panel.
//   AUTH_MODO=local: entras como CORREO_DUENO, sin IAP. El panel no arranca si además
//                    existe K_SERVICE (Cloud Run la define siempre), para que el modo
//                    local nunca llegue a la nube.
//   AUTH_MODO=iap:   cada petición trae x-goog-iap-jwt-assertion; se valida la firma
//                    con las claves públicas de IAP (caché de 1 hora), la audiencia
//                    (IAP_AUDIENCE) y el vencimiento, y el correo debe ser CORREO_DUENO.

import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { ErrorApi } from "./errores";

export type ModoAuth = "local" | "iap";

const URL_CLAVES_IAP = "https://www.gstatic.com/iap/verify/public_key-jwk";
const EMISOR_IAP = "https://cloud.google.com/iap";
export const ENCABEZADO_IAP = "x-goog-iap-jwt-assertion";

type Entorno = Record<string, string | undefined>;

export function modoAuth(env: Entorno = process.env): ModoAuth {
  const modo = env.AUTH_MODO;
  if (modo !== "local" && modo !== "iap") {
    throw new Error(`AUTH_MODO debe ser "local" o "iap"; llegó "${modo ?? ""}".`);
  }
  return modo;
}

/** Se llama al arrancar (instrumentation.ts). Lanza un error si la configuración no es segura. */
export function comprobarArranque(env: Entorno = process.env): void {
  const modo = modoAuth(env);
  if (!env.CORREO_DUENO) throw new Error("Falta CORREO_DUENO.");
  if (modo === "local" && env.K_SERVICE) {
    throw new Error("AUTH_MODO=local no se permite en Cloud Run (existe K_SERVICE).");
  }
  if (modo === "iap" && !env.IAP_AUDIENCE) {
    throw new Error("Falta IAP_AUDIENCE (/projects/NUMERO/locations/REGION/services/panel).");
  }
}

let clavesIap: JWTVerifyGetKey | null = null;

/** Solo para pruebas: reemplaza las claves públicas de IAP. */
export function usarClavesIap(claves: JWTVerifyGetKey | null) {
  clavesIap = claves;
}

function claves(): JWTVerifyGetKey {
  clavesIap ??= createRemoteJWKSet(new URL(URL_CLAVES_IAP), { cacheMaxAge: 60 * 60 * 1000 });
  return clavesIap;
}

const sinAcceso = () => new ErrorApi(403, "SIN_ACCESO", "No tienes acceso a este panel.");

export async function verificarIap(jwt: string | null, env: Entorno = process.env): Promise<string> {
  if (!jwt) throw sinAcceso();
  let correo: unknown;
  try {
    const { payload } = await jwtVerify(jwt, claves(), {
      issuer: EMISOR_IAP,
      audience: env.IAP_AUDIENCE,
      algorithms: ["ES256"],
    });
    correo = payload.email;
  } catch {
    throw sinAcceso();
  }
  const dueno = env.CORREO_DUENO?.toLowerCase();
  if (typeof correo !== "string" || !dueno || correo.toLowerCase() !== dueno) throw sinAcceso();
  return correo;
}

/** Devuelve el correo de quien hace la petición, o lanza ErrorApi 403 SIN_ACCESO. */
export async function correoDe(encabezados: Headers, env: Entorno = process.env): Promise<string> {
  if (modoAuth(env) === "local") {
    if (env.K_SERVICE) throw sinAcceso();
    if (!env.CORREO_DUENO) throw sinAcceso();
    return env.CORREO_DUENO;
  }
  return verificarIap(encabezados.get(ENCABEZADO_IAP), env);
}
