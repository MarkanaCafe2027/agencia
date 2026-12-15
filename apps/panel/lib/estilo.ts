// HU-30: Ajustes › Estilo. Lee y guarda reglas_estilo (máximos y frases prohibidas) y prueba un
// texto con packages/estilo, la misma revisión que usan el worker y la aprobación de piezas.

import { reglasDesdeFilas, revisarTexto, separarHashtags, type ReglasEstilo } from "@agencia/estilo";
import type pg from "pg";
import { z } from "zod";
import { ErrorApi } from "./errores";

export interface Estilo {
  max_emojis: number;
  max_hashtags: number;
  max_exclamaciones: number;
  frases_prohibidas: string[];
}

/** Rangos de la historia: emojis de 0 a 5, hashtags de 0 a 10 y exclamaciones de 0 a 3. */
export const RANGOS = { max_emojis: [0, 5], max_hashtags: [0, 10], max_exclamaciones: [0, 3] } as const;

export const aReglas = (e: Estilo): ReglasEstilo => ({
  maxEmojis: e.max_emojis,
  maxHashtags: e.max_hashtags,
  maxExclamaciones: e.max_exclamaciones,
  frasesProhibidas: e.frases_prohibidas,
});

export async function leerEstilo(db: pg.Pool | pg.PoolClient): Promise<Estilo> {
  const { rows } = await db.query("select tipo, valor, activa from reglas_estilo order by valor");
  const r = reglasDesdeFilas(rows);
  return {
    max_emojis: r.maxEmojis,
    max_hashtags: r.maxHashtags,
    max_exclamaciones: r.maxExclamaciones,
    frases_prohibidas: r.frasesProhibidas,
  };
}

const maximo = (campo: keyof typeof RANGOS, nombre: string) => {
  const [min, max] = RANGOS[campo];
  const msg = `El máximo de ${nombre} va de ${min} a ${max}.`;
  return z.number({ error: msg }).int(msg).min(min, msg).max(max, msg);
};

const esquemaEstilo = z
  .object({
    max_emojis: maximo("max_emojis", "emojis"),
    max_hashtags: maximo("max_hashtags", "hashtags"),
    max_exclamaciones: maximo("max_exclamaciones", "exclamaciones"),
    frases_prohibidas: z
      .array(
        z
          .string({ error: "Cada frase prohibida es un texto." })
          .trim()
          .min(2, "Cada frase prohibida tiene al menos 2 letras.")
          .max(80, "Cada frase prohibida tiene como máximo 80 caracteres."),
        { error: "frases_prohibidas es una lista de textos." },
      )
      .max(100, "Hay como máximo 100 frases prohibidas."),
  })
  .strict();

const clave = (f: string) => f.toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, "");

function validar(entrada: unknown): Estilo {
  const leido = esquemaEstilo.safeParse(entrada);
  if (!leido.success) {
    const mensajes = leido.error.issues.map((i) => (i.code === "unrecognized_keys" ? `No se puede cambiar ${i.keys.join(", ")}.` : i.message));
    throw new ErrorApi(400, "DATOS_INVALIDOS", [...new Set(mensajes)].join(" "));
  }
  // Sin repetidas: «Sumérgete» y «sumergete» son la misma frase.
  const vistas = new Set<string>();
  const frases = leido.data.frases_prohibidas.filter((f) => !vistas.has(clave(f)) && vistas.add(clave(f)));
  return { ...leido.data, frases_prohibidas: frases };
}

/** HU-30: PUT /api/{marca}/estilo. Reemplaza todas las reglas de una vez, en una transacción. */
export async function guardarEstilo(db: pg.Pool, entrada: unknown): Promise<Estilo> {
  const e = validar(entrada);
  const c = await db.connect();
  try {
    await c.query("begin");
    await c.query("delete from reglas_estilo");
    await c.query(
      `insert into reglas_estilo (tipo, valor)
       select * from unnest($1::text[], $2::text[])`,
      [
        ["max_emojis", "max_hashtags", "max_exclamaciones", ...e.frases_prohibidas.map(() => "frase_prohibida")],
        [String(e.max_emojis), String(e.max_hashtags), String(e.max_exclamaciones), ...e.frases_prohibidas],
      ],
    );
    await c.query("commit");
  } catch (err) {
    await c.query("rollback").catch(() => {});
    throw err;
  } finally {
    c.release();
  }
  return leerEstilo(db);
}

export interface Prueba {
  ok: boolean;
  problemas: string[];
}

/** Revisa un texto (con sus hashtags al final) contra las reglas dadas. */
export function probarTexto(texto: string, reglas: ReglasEstilo): Prueba {
  const { cuerpo, hashtags } = separarHashtags(texto);
  const problemas = revisarTexto(cuerpo, hashtags, reglas).map((f) => f.mensaje);
  return { ok: problemas.length === 0, problemas };
}

const esquemaPrueba = z
  .object({
    texto: z.string({ error: "Escribe un texto para probar." }).max(5000, "El texto tiene como máximo 5,000 caracteres."),
    /** Opcional: reglas sin guardar, para probar antes de guardar. */
    reglas: z.unknown().optional(),
  })
  .strict();

/** HU-30: POST /api/{marca}/estilo/probar con { texto } → { ok, problemas }. */
export async function probar(db: pg.Pool, entrada: unknown): Promise<Prueba> {
  const leido = esquemaPrueba.safeParse(entrada);
  if (!leido.success) throw new ErrorApi(400, "DATOS_INVALIDOS", leido.error.issues.map((i) => i.message).join(" "));
  const estilo = leido.data.reglas === undefined ? await leerEstilo(db) : validar(leido.data.reglas);
  return probarTexto(leido.data.texto, aReglas(estilo));
}
