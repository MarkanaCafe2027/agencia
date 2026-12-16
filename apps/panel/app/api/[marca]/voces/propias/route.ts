// D172: «Grabo yo las voces». GET dice si está activo; PATCH { activo } lo cambia. Con la opción
// activa, el plan no genera voces con IA y cada video espera la grabación del dueño. Funciona con
// la marca apagada (Ajustes sí se usa, D150).
import { rutaDeMarca } from "@/lib/api";
import { db } from "@/lib/db";
import { leerJson } from "@/lib/errores";
import { cambiarVocesPropias, leerVocesPropias } from "@/lib/grabaciones";

export const GET = rutaDeMarca(async (_req, { marca }) => Response.json({ activo: await leerVocesPropias(db(marca)) }), { permitirApagada: true });

export const PATCH = rutaDeMarca(async (req, { marca }) => Response.json(await cambiarVocesPropias(db(marca), await leerJson(req))), {
  permitirApagada: true,
});
