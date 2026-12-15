// HU-06: la semana como calendario de 7 días (lista por día en el celular), con filtros en la URL,
// Generar plan ahora (HU-05), Aprobar todo (HU-09), Comentar el plan (HU-14), el enlace a Tendencias (HU-18) y el detalle de la pieza en un panel lateral.

import Link from "next/link";
import { notFound } from "next/navigation";
import { DetallePieza } from "@/components/pieza/detalle";
import { AprobarTodo } from "@/components/semana/aprobar-todo";
import { ComentarPlan } from "@/components/semana/comentar-plan";
import { GenerarPlan } from "@/components/semana/generar-plan";
import { TarjetaPieza } from "@/components/semana/tarjeta-pieza";
import { planParaComentar } from "@/lib/comentar-plan";
import { hayDistritosActivos } from "@/lib/contexto";
import { db } from "@/lib/db";
import { hayPlanEnCurso } from "@/lib/ejecuciones";
import { redesParaPlan } from "@/lib/redes-plan";
import { ErrorApi } from "@/lib/errores";
import { ESTADO_UI } from "@/lib/estados";
import { esFecha, etiquetaDia, fechaLima, lunesDe, sumarDias } from "@/lib/hora";
import { esMarca } from "@/lib/marcas";
import { detallePieza, ESTADOS, leerFiltros, REDES, reglasEstilo, semana, semanaActual, type FiltrosSemana } from "@/lib/piezas";
import { NOMBRE_RED } from "@/lib/redes";

type Busqueda = Record<string, string | string[] | undefined>;

function enlace(marca: string, valores: Record<string, string | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(valores)) if (v) p.set(k, v);
  const q = p.toString();
  return `/${marca}/semana${q ? `?${q}` : ""}`;
}

export default async function Semana({ params, searchParams }: PageProps<"/[marca]/semana">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const busqueda: Busqueda = await searchParams;

  let filtros: FiltrosSemana;
  try {
    filtros = leerFiltros(busqueda);
  } catch (e) {
    if (e instanceof ErrorApi) filtros = {};
    else throw e;
  }
  const pedida = typeof busqueda.semana === "string" && esFecha(busqueda.semana) ? lunesDe(busqueda.semana) : undefined;
  const desde = pedida ?? semanaActual();
  const piezaId = typeof busqueda.pieza === "string" ? busqueda.pieza : undefined;

  const pool = db(marca);
  const [datos, enCurso, reglas, abierta, redes, hayDistritos, plan] = await Promise.all([
    semana(pool, desde, filtros),
    hayPlanEnCurso(pool),
    reglasEstilo(pool),
    piezaId ? detallePieza(pool, piezaId).catch(() => null) : null,
    redesParaPlan(pool),
    hayDistritosActivos(pool),
    planParaComentar(pool, desde),
  ]);

  const base = { semana: pedida, red: filtros.red, estado: filtros.estado };
  const total = datos.dias.reduce((n, d) => n + d.piezas.length, 0);
  const borradores = datos.dias.reduce((n, d) => n + d.piezas.filter((p) => p.estado === "borrador").length, 0);
  const hoy = fechaLima(new Date());

  return (
    <div data-testid="semana" data-filtro={filtros.estado ?? ""}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl">Semana</h1>
        <nav aria-label="Cambiar de semana" className="flex items-center gap-1">
          <Link href={enlace(marca, { ...base, semana: sumarDias(desde, -7) })} aria-label="Semana anterior" className="rounded-full border-2 border-negro px-3 py-1">
            ←
          </Link>
          <Link href={enlace(marca, { ...base, semana: undefined })} className="rounded-full border-2 border-negro px-3 py-1 text-sm font-semibold">
            Hoy
          </Link>
          <Link href={enlace(marca, { ...base, semana: sumarDias(desde, 7) })} aria-label="Semana siguiente" className="rounded-full border-2 border-negro px-3 py-1">
            →
          </Link>
        </nav>
        <p className="text-sm text-gris" data-testid="rango">
          {etiquetaDia(datos.desde)} al {etiquetaDia(datos.hasta)}
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-start gap-3">
        <GenerarPlan marca={marca} enCurso={enCurso} redes={redes} sinDistritos={!hayDistritos} />
        <AprobarTodo marca={marca} desde={datos.desde} hasta={datos.hasta} borradores={borradores} />
        {plan && <ComentarPlan marca={marca} plan={plan} />}
        <Link href={`/${marca}/semana/tendencias`} className="rounded-full border-2 border-negro px-4 py-1.5 font-semibold">
          Tendencias
        </Link>
      </div>

      <form method="get" action={`/${marca}/semana`} className="mt-4 flex flex-wrap items-end gap-3 text-sm" aria-label="Filtros">
        {pedida && <input type="hidden" name="semana" value={pedida} />}
        <label>
          <span className="block font-semibold">Red</span>
          <select name="red" defaultValue={filtros.red ?? ""} className="rounded-lg border-2 border-negro bg-white px-2 py-1">
            <option value="">Todas</option>
            {REDES.map((r) => (
              <option key={r} value={r}>
                {NOMBRE_RED[r]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="block font-semibold">Estado</span>
          <select name="estado" defaultValue={filtros.estado ?? ""} className="rounded-lg border-2 border-negro bg-white px-2 py-1">
            <option value="">Todos</option>
            {ESTADOS.map((e) => (
              <option key={e} value={e}>
                {ESTADO_UI[e].etiqueta}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-full bg-negro px-4 py-1.5 font-semibold text-white">
          Filtrar
        </button>
        {(filtros.red || filtros.estado) && (
          <Link href={enlace(marca, { semana: pedida })} className="py-1.5 underline">
            Quitar filtros
          </Link>
        )}
      </form>

      {total === 0 ? (
        <div className="mt-6 rounded-2xl bg-menta-claro p-6" data-testid="semana-vacia">
          <p className="font-semibold">
            {filtros.red || filtros.estado ? "No hay piezas con esos filtros esta semana." : "Esta semana no tiene piezas."}
          </p>
          <p className="mt-1 text-sm">El plan se genera el lunes a las 7 a.m., o ahora mismo con el botón.</p>
          <div className="mt-3">
            <GenerarPlan marca={marca} enCurso={enCurso} redes={redes} sinDistritos={!hayDistritos} />
          </div>
        </div>
      ) : (
        <ol className="mt-6 grid gap-4 md:grid-cols-7 md:gap-2" data-testid="calendario">
          {datos.dias.map((d) => (
            <li
              key={d.fecha}
              data-fecha={d.fecha}
              data-testid="dia"
              className={`${d.piezas.length ? "" : "hidden md:block"} min-w-0`}
            >
              <h2 className={`text-base ${d.fecha === hoy ? "underline decoration-4 decoration-acento underline-offset-4" : ""}`}>
                {etiquetaDia(d.fecha)}
              </h2>
              {d.fechas_clave.map((f) => (
                <p key={f} className="mt-1 rounded-full bg-negro px-2 py-0.5 text-xs text-white" data-testid="fecha-clave">
                  {f}
                </p>
              ))}
              <ul className="mt-2 space-y-2">
                {d.piezas.map((p) => (
                  <li key={p.id}>
                    <TarjetaPieza pieza={p} abierta={p.id === piezaId} href={enlace(marca, { ...base, pieza: p.id })} />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}

      {abierta && (
        <aside
          aria-label="Detalle de la pieza"
          className="fixed inset-0 z-20 overflow-y-auto bg-white p-4 shadow-2xl md:inset-y-0 md:left-auto md:right-0 md:w-[30rem] md:border-l-4 md:border-acento"
        >
          <Link href={enlace(marca, base)} scroll={false} className="mb-3 inline-block rounded-full border-2 border-negro px-3 py-1 text-sm font-semibold">
            Cerrar
          </Link>
          <DetallePieza marca={marca} pieza={abierta} reglas={reglas} />
        </aside>
      )}
    </div>
  );
}
