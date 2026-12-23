// D178: en Ajustes › Medios, los modelos de una misma plataforma se eligen en dos pasos:
// «Proveedor» (Higgsfield) y «Modelo». El resto de proveedores es una sola opción cada uno.

import type { ProveedorMedio } from "./medios";

export interface GrupoProveedor {
  id: string;
  nombre: string;
  modelos: (ProveedorMedio & { modelo_nombre: string })[];
}

/** Claves de proveedores_medios que comparten plataforma: prefijo → nombre que se muestra. */
const PLATAFORMAS: Record<string, string> = { higgsfield: "Higgsfield" };

export function agruparProveedores(proveedores: ProveedorMedio[]): GrupoProveedor[] {
  const grupos = new Map<string, GrupoProveedor>();
  for (const p of proveedores) {
    const prefijo = p.clave.split("_")[0];
    const plataforma = PLATAFORMAS[prefijo];
    const id = plataforma ? prefijo : p.clave;
    const grupo = grupos.get(id) ?? { id, nombre: plataforma ?? p.nombre, modelos: [] };
    grupo.modelos.push({ ...p, modelo_nombre: plataforma ? p.nombre.replace(` (${plataforma})`, "") : p.nombre });
    grupos.set(id, grupo);
  }
  return [...grupos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}
