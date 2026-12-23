import { describe, expect, it } from "vitest";
import { agruparProveedores } from "../../lib/proveedores";

const p = (clave: string, nombre: string) => ({ clave, nombre, costo_unidad_usd: 0.1, falta: null });

describe("agruparProveedores (D178)", () => {
  it("junta los modelos de Higgsfield y deja solos a los demás", () => {
    const g = agruparProveedores([
      p("higgsfield_seedance", "Seedance 2.0 (Higgsfield)"),
      p("runway", "Runway"),
      p("higgsfield_wan3", "Wan 3.0 (Higgsfield)"),
    ]);
    expect(g.map((x) => x.nombre)).toEqual(["Higgsfield", "Runway"]);
    expect(g[0].modelos.map((m) => [m.clave, m.modelo_nombre])).toEqual([
      ["higgsfield_seedance", "Seedance 2.0"],
      ["higgsfield_wan3", "Wan 3.0"],
    ]);
    expect(g[1]).toMatchObject({ id: "runway", modelos: [{ clave: "runway", modelo_nombre: "Runway" }] });
  });
});
