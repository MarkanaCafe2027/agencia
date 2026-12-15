// HU-20 paso 1: POST /api/{marca}/biblioteca/subidas { nombre, tipo, tamano } → { subida_id, url, expira }.
import { rutaDeMarca } from "@/lib/api";
import { leerJson } from "@/lib/errores";
import { crearSubida } from "@/lib/subidas";

export const POST = rutaDeMarca(async (req, { marca }) => Response.json(crearSubida(marca, await leerJson(req)), { status: 201 }));
