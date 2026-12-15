// Datos de ejemplo para las pruebas de pantalla, cargados con el usuario postgres de la base local.

import pg from "pg";
import { fechaLima, lunesDe, sumarDias } from "../lib/hora";

export async function conAdmin<T>(trabajo: (c: pg.Client) => Promise<T>): Promise<T> {
  const c = new pg.Client({
    host: process.env.DB_HOST_PRUEBAS ?? "127.0.0.1",
    port: Number(process.env.DB_PORT_PRUEBAS ?? 5432),
    database: "markana",
    user: "postgres",
    password: process.env.POSTGRES_PASSWORD,
  });
  await c.connect();
  try {
    return await trabajo(c);
  } finally {
    await c.end();
  }
}

/** Deja Markana sin piezas ni ejecuciones, con Instagram y Facebook activas. Devuelve el id de Instagram. */
export async function limpiar(): Promise<string> {
  return conAdmin(async (c) => {
    await c.query("truncate aprobaciones, metricas, piezas, pasos_ejecucion, ejecuciones, avisos, cuentas_sociales cascade");
    const { rows } = await c.query(
      `insert into cuentas_sociales (red, handle, publica_auto) values
         ('instagram', '@markana_cafe', true), ('facebook', 'Markana Café', true) returning id, red`,
    );
    return rows.find((r) => r.red === "instagram").id;
  });
}

export async function insertarPieza(cuenta: string, estado: string, programada: Date, texto: string): Promise<string> {
  return conAdmin(async (c) => {
    const { rows } = await c.query(
      `insert into piezas (cuenta_social_id, formato, estado, programada_para, texto) values ($1, 'post', $2, $3, $4) returning id`,
      [cuenta, estado, programada, texto],
    );
    return rows[0].id;
  });
}

/** Lunes de la semana siguiente (en Lima): todas sus horas están en el futuro. */
export function lunesSiguiente(): string {
  return sumarDias(lunesDe(fechaLima(new Date())), 7);
}

/** Instante de una fecha y hora de Lima. */
export const enLima = (fecha: string, hora: string) => new Date(`${fecha}T${hora}:00-05:00`);

export const TEXTO_OK = "Un buen café donde estés. Arma tu evento con nosotros.\n\n#MarkanaCafe #CoffeeCart";
