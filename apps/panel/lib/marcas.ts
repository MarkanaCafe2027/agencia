// Marcas que conoce el panel. La marca solo elige la conexión: nunca va como parámetro SQL.

export const MARCAS = ["markana", "consultora"] as const;
export type Marca = (typeof MARCAS)[number];
export const MARCA_POR_DEFECTO: Marca = "markana";

export function esMarca(valor: string | undefined | null): valor is Marca {
  return !!valor && (MARCAS as readonly string[]).includes(valor);
}

/**
 * MARCAS_ACTIVAS (Paso 14.1, D150): las marcas encendidas en este despliegue, separadas por comas.
 * Sin la variable (en local) no limita nada. Una marca fuera de la lista cuenta como apagada:
 * sale en el selector con «Apagada», solo deja usar Ajustes y su API responde 423.
 */
export function enMarcasActivas(marca: Marca, env: Record<string, string | undefined> = process.env): boolean {
  const lista = env.MARCAS_ACTIVAS?.trim();
  if (!lista) return true;
  return lista.split(",").map((m) => m.trim()).includes(marca);
}

/** Nombre de la cookie con la última marca usada (365 días). */
export const COOKIE_MARCA = "marca";
export const COOKIE_MARCA_SEGUNDOS = 365 * 24 * 60 * 60;

/** Misma pantalla en la otra marca. Una pieza es de una sola marca: ahí se vuelve a Semana. */
export function rutaEnMarca(ruta: string, marca: string): string {
  const [, , seccion] = ruta.split("/");
  if (!seccion) return `/${marca}/inicio`;
  if (seccion === "pieza") return `/${marca}/semana`;
  return `/${marca}/${seccion}`;
}
