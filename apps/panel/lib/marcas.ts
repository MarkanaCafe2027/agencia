// Marcas que conoce el panel. La marca solo elige la conexión: nunca va como parámetro SQL.

export const MARCAS = ["markana", "consultora"] as const;
export type Marca = (typeof MARCAS)[number];
export const MARCA_POR_DEFECTO: Marca = "markana";

export function esMarca(valor: string | undefined | null): valor is Marca {
  return !!valor && (MARCAS as readonly string[]).includes(valor);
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
