import { COLOR } from "@agencia/estilo";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { CSSProperties } from "react";
import { Campana } from "@/components/campana";
import { MenuPrincipal } from "@/components/menu-principal";
import { SelectorMarca } from "@/components/selector-marca";
import { contraste, textoSobre } from "@/lib/color";
import { resumenMarcas } from "@/lib/marca-datos";
import { esMarca } from "@/lib/marcas";

/** Color de títulos: el de la marca si se lee bien sobre blanco; si no, verde oscuro (Markana) o negro. */
function colorTitulo(slug: string, color: string): string {
  if (contraste(color, COLOR.blanco) >= 4.5) return color;
  return slug === "markana" ? COLOR.verdeOscuro : COLOR.negro;
}

export default async function LayoutMarca({ children, params }: LayoutProps<"/[marca]">) {
  await connection();
  const { marca } = await params;
  if (!esMarca(marca)) notFound();

  const marcas = await resumenMarcas();
  const actual = marcas.find((m) => m.slug === marca)!;
  const estilo = {
    "--acento": actual.color,
    "--sobre-acento": textoSobre(actual.color),
    "--titulo": colorTitulo(actual.slug, actual.color),
  } as CSSProperties;

  return (
    <div style={estilo} className="flex min-h-screen flex-col" data-marca={marca}>
      <header className="border-b-4 border-acento bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <SelectorMarca actual={actual} marcas={marcas} />
          {/* HU-26: campana arriba a la derecha; una marca apagada no genera avisos. */}
          <div className="ml-auto md:order-last">{actual.activa && <Campana marca={marca} />}</div>
          <div className="w-full md:w-auto">
            <MenuPrincipal marca={marca} />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
    </div>
  );
}
