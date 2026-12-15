// HU-29: Ajustes › Medios. Una tarjeta por fila de medios_config (imagen y video; voz y música
// llegan con 006_audio.sql en E3 y aparecen solas): proveedor, respaldo, interruptor, límite
// mensual, gasto del mes en hora de Lima y costo por unidad. Cambiar el proveedor usa
// usar_proveedor, como pide la historia.

import type pg from "pg";
import { z } from "zod";
import { ErrorApi } from "./errores";
import { dinero } from "./gasto";

export interface ProveedorMedio {
  clave: string;
  nombre: string;
  costo_unidad_usd: number | null;
  /** Lo que falta para usarlo de verdad (modelo de ejemplo o costo sin cargar), o null. */
  falta: string | null;
}

export interface TarjetaMedio {
  tipo: string;
  activo: boolean;
  proveedor: string;
  respaldo: string | null;
  limite_usd: number;
  gasto_mes_usd: number;
  /** Por imagen, por segundo, por carácter o por 30 s. */
  unidad: string;
  proveedores: ProveedorMedio[];
}

const ORDEN = ["imagen", "video", "voz", "musica"];
const UNIDAD: Record<string, string> = { imagen: "por imagen", video: "por segundo", voz: "por carácter", musica: "por 30 s" };

const INICIO_MES = `date_trunc('month', ($1::timestamptz at time zone 'America/Lima')) at time zone 'America/Lima'`;

function falta(p: { modelo: string; costo: unknown }): string | null {
  const partes: string[] = [];
  if (!p.modelo || p.modelo.startsWith("MODELO_")) partes.push("falta el ID del modelo");
  if (p.costo == null) partes.push("falta su costo por unidad");
  return partes.length ? `${partes.join(" y ")} (se cargan al configurarlo en la nube)` : null;
}

export async function listarMedios(db: pg.Pool | pg.PoolClient, ahora: Date = new Date()): Promise<TarjetaMedio[]> {
  const [config, proveedores, gasto] = await Promise.all([
    db.query(
      `select m.tipo, m.habilitado, m.limite_mensual_usd, p.clave as proveedor, r.clave as respaldo
         from medios_config m join proveedores_medios p on p.id = m.proveedor_id
         left join proveedores_medios r on r.id = m.respaldo_id`,
    ),
    // El simulado no se elige aquí: solo corre en local con MEDIOS_MODO=simulado (D114).
    db.query(
      `select tipo, clave, nombre, modelo, costo_unidad_usd as costo from proveedores_medios
        where activo and clave not like 'simulado\\_%' order by nombre`,
    ),
    db.query(
      `select tipo, coalesce(sum(costo_usd), 0) as total from medios_generados where creado_en >= ${INICIO_MES} group by tipo`,
      [ahora.toISOString()],
    ),
  ]);
  return config.rows
    .sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo))
    .map((c) => ({
      tipo: c.tipo,
      activo: c.habilitado,
      proveedor: c.proveedor,
      respaldo: c.respaldo,
      limite_usd: dinero(c.limite_mensual_usd),
      gasto_mes_usd: dinero(gasto.rows.find((g) => g.tipo === c.tipo)?.total),
      unidad: UNIDAD[c.tipo] ?? "por unidad",
      proveedores: proveedores.rows
        .filter((p) => p.tipo === c.tipo)
        .map((p) => ({ clave: p.clave, nombre: p.nombre, costo_unidad_usd: p.costo == null ? null : Number(p.costo), falta: falta(p) })),
    }));
}

const esquemaCambio = z
  .object({
    proveedor: z.string().min(1, "Elige un proveedor.").optional(),
    respaldo: z.string().min(1).nullable().optional(),
    activo: z.boolean({ error: "activo es verdadero o falso." }).optional(),
    limite_usd: z
      .number({ error: "El límite mensual es un número en dólares." })
      .min(0, "El límite mensual no puede ser negativo.")
      .max(1000, "El límite mensual va hasta US$1,000.")
      .optional(),
  })
  .strict()
  .refine((o) => Object.keys(o).length > 0, { message: "No llegó ningún cambio." });

/** HU-29: PATCH /api/{marca}/medios/{tipo} con { proveedor, respaldo, activo, limite_usd }. */
export async function cambiarMedio(db: pg.Pool, tipo: string, entrada: unknown): Promise<TarjetaMedio> {
  const leido = esquemaCambio.safeParse(entrada);
  if (!leido.success) {
    const mensajes = leido.error.issues.map((i) => (i.code === "unrecognized_keys" ? `No se puede cambiar ${i.keys.join(", ")}.` : i.message));
    throw new ErrorApi(400, "DATOS_INVALIDOS", mensajes.join(" "));
  }
  const cambios = leido.data;

  const c = await db.connect();
  try {
    await c.query("begin");
    const { rows } = await c.query(
      `select m.habilitado, p.clave as proveedor from medios_config m join proveedores_medios p on p.id = m.proveedor_id
        where m.tipo = $1 for update of m`,
      [tipo],
    );
    if (!rows[0]) throw new ErrorApi(404, "TIPO_NO_EXISTE", `No hay medios de tipo "${tipo}".`);
    const activo = cambios.activo ?? rows[0].habilitado;
    const elegible = async (clave: string) => {
      const { rowCount } = await c.query(
        `select 1 from proveedores_medios where clave = $1 and tipo = $2 and activo and clave not like 'simulado\\_%'`,
        [clave, tipo],
      );
      if (!rowCount) throw new ErrorApi(400, "PROVEEDOR_INVALIDO", `«${clave}» no es un proveedor activo de ${tipo}.`);
    };

    if (cambios.proveedor !== undefined) {
      await elegible(cambios.proveedor);
      // usar_proveedor cambia el proveedor y el interruptor, y quita el respaldo si quedaría igual.
      await c.query("select usar_proveedor($1, $2, $3)", [tipo, cambios.proveedor, activo]);
    } else if (cambios.activo !== undefined) {
      await c.query("update medios_config set habilitado = $2 where tipo = $1", [tipo, activo]);
    }
    if (cambios.respaldo !== undefined) {
      const principal = cambios.proveedor ?? rows[0].proveedor;
      if (cambios.respaldo && cambios.respaldo === principal) {
        throw new ErrorApi(400, "RESPALDO_IGUAL", "El respaldo tiene que ser un proveedor distinto del principal.");
      }
      if (cambios.respaldo) await elegible(cambios.respaldo);
      await c.query(
        `update medios_config set respaldo_id = (select id from proveedores_medios where clave = $2) where tipo = $1`,
        [tipo, cambios.respaldo],
      );
    }
    if (cambios.limite_usd !== undefined) {
      await c.query("update medios_config set limite_mensual_usd = $2 where tipo = $1", [tipo, Math.round(cambios.limite_usd * 100) / 100]);
    }
    await c.query("commit");
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
  return (await listarMedios(db)).find((t) => t.tipo === tipo)!;
}
