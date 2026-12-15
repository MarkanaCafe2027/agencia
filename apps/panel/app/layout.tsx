import { COLOR, TINTA } from "@agencia/estilo";
import type { Metadata } from "next";
import { DM_Sans, Fredoka } from "next/font/google";
import "./globals.css";

// Letras del libro de marca: Fredoka para títulos (en mayúsculas) y DM Sans para textos.
const fredoka = Fredoka({ variable: "--font-fredoka", subsets: ["latin"], weight: ["500", "600"] });
const dmSans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Agencia · Panel",
  description: "Panel privado de la agencia de agentes",
  robots: { index: false, follow: false },
};

/** Variables CSS con los colores del libro de marca (tokens.json), para globals.css. */
const VARIABLES_MARCA = `:root{${[
  ["verde-markana", COLOR.verdeMarkana],
  ["verde-oscuro", COLOR.verdeOscuro],
  ["negro", COLOR.negro],
  ["blanco", COLOR.blanco],
  ["menta-claro", COLOR.mentaClaro],
  ["celeste", COLOR.celeste],
  ["tinta-secundaria", TINTA.secundaria],
  ["tinta-apagada", TINTA.apagada],
]
  .map(([n, v]) => `--t-${n}:${v}`)
  .join(";")}}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${fredoka.variable} ${dmSans.variable} h-full antialiased`}>
      <head>
        <style>{VARIABLES_MARCA}</style>
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
