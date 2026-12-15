// HU-27: Resultados. Período de 7, 30 o 90 días (?periodo=), totales contra el período anterior,
// gráficos por red, combinación, tipo de contexto y hora, la tabla de piezas y el último reporte.

import Link from "next/link";
import { notFound } from "next/navigation";
import { Barras, formatoNumero, type Barra } from "@/components/resultados/barras";
import { TarjetaReporte } from "@/components/resultados/reporte";
import { TablaPiezas } from "@/components/resultados/tabla";
import { db } from "@/lib/db";
import { etiquetaDia } from "@/lib/hora";
import { esMarca } from "@/lib/marcas";
import { NOMBRE_RED } from "@/lib/redes";
import {
  esPeriodo,
  METRICAS,
  NOMBRE_METRICA,
  PERIODOS,
  rangoDePeriodo,
  resultados,
  ultimoReporte,
  type Grupo,
  type Periodo,
  type Totales,
} from "@/lib/resultados";

const COMBINACION: Record<string, string> = {
  texto_imagen: "Texto e imagen",
  texto_carrusel: "Carrusel",
  texto_video: "Texto y video",
  solo_video: "Solo video",
  solo_texto: "Solo texto",
};
const CONTEXTO: Record<string, string> = { fecha: "Fecha", tendencia: "Tendencia", distrito: "Distrito" };

const piezasTexto = (n: number) => `${n} ${n === 1 ? "pieza" : "piezas"}`;

function promedios(grupos: Grupo[] | null, nombre: (c: string) => string): Barra[] | null {
  return (
    grupos?.map((g) => ({
      clave: g.clave,
      etiqueta: nombre(g.clave),
      valor: g.alcance_promedio,
      detalle: `${nombre(g.clave)}: ${formatoNumero(g.alcance_promedio)} de alcance promedio · ${piezasTexto(g.piezas)}${
        g.medidas < g.piezas ? ` (${g.medidas} con métricas)` : ""
      }`,
    })) ?? null
  );
}

function Variacion({ v }: { v: number | null }) {
  if (v === null) return <span className="text-gris">sin comparación</span>;
  const signo = v > 0 ? "▲" : v < 0 ? "▼" : "=";
  return (
    <span>
      <span aria-hidden>{signo} </span>
      {v > 0 ? "+" : ""}
      {v.toLocaleString("es-PE")} %<span className="sr-only"> contra el período anterior</span>
    </span>
  );
}

export default async function Resultados({ params, searchParams }: PageProps<"/[marca]/resultados">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const busqueda = await searchParams;
  const periodo: Periodo = esPeriodo(busqueda.periodo) ? (Number(busqueda.periodo) as Periodo) : 30;
  const pool = db(marca);
  const [r, reporte] = await Promise.all([resultados(pool, rangoDePeriodo(periodo)), ultimoReporte(pool)]);

  const tiles: { clave: keyof Totales; nombre: string }[] = [
    { clave: "piezas", nombre: "Piezas publicadas" },
    ...METRICAS.map((m) => ({ clave: m, nombre: NOMBRE_METRICA[m] })),
  ];
  const porRed: Barra[] = r.por_red.map((g) => ({
    clave: g.clave,
    etiqueta: NOMBRE_RED[g.clave] ?? g.clave,
    valor: g.medidas ? g.alcance : null,
    detalle: `${NOMBRE_RED[g.clave] ?? g.clave}: ${g.medidas ? formatoNumero(g.alcance) : "sin métricas"} de alcance · ${piezasTexto(g.piezas)}`,
  }));

  return (
    <div className="mx-auto grid max-w-6xl gap-6 [&>*]:min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl">Resultados</h1>
          <p className="mt-1 text-gris">
            Del {etiquetaDia(r.desde)} al {etiquetaDia(r.hasta)}. Comparado con los {periodo} días anteriores.
          </p>
        </div>
        <nav aria-label="Período" className="flex rounded-full border-2 border-negro p-0.5">
          {PERIODOS.map((p) => (
            <Link
              key={p}
              href={`/${marca}/resultados?periodo=${p}`}
              aria-current={p === periodo ? "page" : undefined}
              className={`rounded-full px-3 py-1 text-sm font-semibold ${p === periodo ? "bg-negro text-white" : ""}`}
            >
              {p} días
            </Link>
          ))}
        </nav>
      </div>

      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Totales del período">
        {tiles.map((t) => (
          <li key={t.clave} data-testid={`total-${t.clave}`} className="rounded-2xl border-2 border-negro/10 bg-white p-3">
            <p className="text-sm text-gris">{t.nombre}</p>
            <p className="text-2xl font-semibold tabular-nums" data-testid="valor">
              {formatoNumero(r.totales[t.clave])}
            </p>
            <p className="text-xs tabular-nums" data-testid="variacion">
              <Variacion v={r.variacion[t.clave]} />
            </p>
          </li>
        ))}
      </ul>

      <div className="grid gap-4 lg:grid-cols-2">
        <Barras testid="grafico-red" titulo="Alcance por red" barras={porRed} vacio="No hay piezas publicadas en este período." />
        <Barras
          testid="grafico-hora"
          titulo="Alcance promedio por hora de publicación"
          barras={promedios(r.por_hora, (h) => `${Number(h)}:00`)}
          vacio="No hay piezas publicadas en este período."
        />
        <Barras
          testid="grafico-combinacion"
          titulo="Alcance promedio por combinación"
          barras={promedios(r.por_combinacion, (c) => COMBINACION[c] ?? c)}
          vacio={r.por_combinacion === null ? "Llega con las combinaciones de formato (Paso 9)." : "Ninguna pieza del período tiene combinación."}
        />
        <Barras
          testid="grafico-contexto"
          titulo="Alcance promedio por tipo de contexto"
          barras={promedios(r.por_contexto, (c) => CONTEXTO[c] ?? c)}
          vacio={r.por_contexto === null ? "Llega con el contexto de cada pieza: fecha, tendencia o distrito (Paso 9)." : "Ninguna pieza del período tiene contexto."}
        />
      </div>

      <TarjetaReporte reporte={reporte} marca={marca} />
      <TablaPiezas marca={marca} piezas={r.piezas} />
    </div>
  );
}
