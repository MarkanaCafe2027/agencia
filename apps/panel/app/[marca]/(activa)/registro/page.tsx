// HU-33: Registro. Totales del mes, filtros (fecha, tipo, agente, estado), la lista de ejecuciones
// y, con ?ejecucion=id, sus pasos en orden. Exportar CSV usa los mismos filtros.

import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { ErrorApi } from "@/lib/errores";
import { duracion, fechaHoraCorta, usd } from "@/lib/formato";
import { esMarca } from "@/lib/marcas";
import { NOMBRE_RED } from "@/lib/redes-plan";
import {
  agentesParaFiltro,
  detalleEjecucion,
  ESTADOS_EJECUCION,
  leerFiltrosRegistro,
  listarRegistro,
  NOMBRE_ESTADO_EJECUCION,
  NOMBRE_TIPO,
  TIPOS_EJECUCION,
  type FiltrosRegistro,
} from "@/lib/registro";

type Busqueda = Record<string, string | string[] | undefined>;

function consulta(f: Partial<FiltrosRegistro>, extra: Record<string, string | undefined> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, ...extra })) {
    if (v !== undefined && v !== "" && !(k === "pagina" && v === 1)) p.set(k, String(v));
  }
  const q = p.toString();
  return q ? `?${q}` : "";
}

const campo = "rounded-lg border-2 border-negro bg-white px-2 py-1.5 text-sm";

function Estado({ estado }: { estado: string }) {
  const clase = estado === "error" ? "bg-negro text-white" : estado === "ok" ? "bg-menta-claro" : "border border-negro";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${clase}`}>{NOMBRE_ESTADO_EJECUCION[estado] ?? estado}</span>;
}

export default async function Registro({ params, searchParams }: PageProps<"/[marca]/registro">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const busqueda: Busqueda = await searchParams;

  let filtros: FiltrosRegistro;
  let filtroInvalido: string | null = null;
  try {
    filtros = leerFiltrosRegistro(busqueda);
  } catch (e) {
    if (!(e instanceof ErrorApi)) throw e;
    filtros = { pagina: 1 };
    filtroInvalido = e.message;
  }
  const ejecucionId = typeof busqueda.ejecucion === "string" ? busqueda.ejecucion : undefined;

  const pool = db(marca);
  const [datos, agentes, abierta] = await Promise.all([
    listarRegistro(pool, filtros),
    agentesParaFiltro(pool),
    ejecucionId ? detalleEjecucion(pool, ejecucionId).catch(() => null) : null,
  ]);
  const { pagina: _p, ...sinPagina } = filtros;
  const paginas = Math.max(1, Math.ceil(datos.total / datos.por_pagina));
  const t = datos.totales_mes;

  return (
    <div data-testid="registro">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl">Registro</h1>
        <a
          href={`/api/${marca}/registro.csv${consulta(sinPagina)}`}
          download
          className="ml-auto rounded-full bg-acento px-4 py-2 font-semibold text-sobre-acento"
        >
          Exportar CSV
        </a>
      </div>

      <section aria-label="Totales del mes" className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3" data-testid="totales-mes">
        <div className="rounded-xl bg-menta-claro p-3">
          <p className="text-xs font-semibold">Modelos este mes</p>
          <p className="text-2xl font-semibold">{usd(t.modelos_usd, 2)}</p>
        </div>
        <div className="rounded-xl bg-menta-claro p-3">
          <p className="text-xs font-semibold">Medios este mes</p>
          <p className="text-2xl font-semibold">{usd(t.medios_usd, 2)}</p>
        </div>
        <div className="col-span-2 rounded-xl border-2 border-negro p-3 md:col-span-1">
          <p className="text-xs font-semibold">Límite de medios</p>
          <p className="text-2xl font-semibold">{t.limite_medios_usd == null ? "Sin límite" : usd(t.limite_medios_usd, 2)}</p>
        </div>
      </section>

      <form method="get" className="mt-4 flex flex-wrap items-end gap-3" aria-label="Filtros">
        <label className="text-xs font-semibold">
          Desde
          <input type="date" name="desde" defaultValue={filtros.desde} className={`${campo} block`} />
        </label>
        <label className="text-xs font-semibold">
          Hasta
          <input type="date" name="hasta" defaultValue={filtros.hasta} className={`${campo} block`} />
        </label>
        <label className="text-xs font-semibold">
          Tipo
          <select name="tipo" defaultValue={filtros.tipo ?? ""} className={`${campo} block`}>
            <option value="">Todos</option>
            {TIPOS_EJECUCION.map((x) => (
              <option key={x} value={x}>
                {NOMBRE_TIPO[x]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Agente
          <select name="agente" defaultValue={filtros.agente ?? ""} className={`${campo} block`}>
            <option value="">Todos</option>
            {agentes.map((a) => (
              <option key={a.clave} value={a.clave}>
                {a.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Estado
          <select name="estado" defaultValue={filtros.estado ?? ""} className={`${campo} block`}>
            <option value="">Todos</option>
            {ESTADOS_EJECUCION.map((x) => (
              <option key={x} value={x}>
                {NOMBRE_ESTADO_EJECUCION[x]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-full bg-negro px-4 py-2 text-sm font-semibold text-white">
          Filtrar
        </button>
        <Link href={`/${marca}/registro`} className="py-2 text-sm underline">
          Quitar filtros
        </Link>
      </form>
      {filtroInvalido && (
        <p role="alert" className="mt-2 text-sm font-semibold">
          {filtroInvalido} Muestro todo.
        </p>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section aria-label="Ejecuciones">
          <p className="text-sm text-gris">
            {datos.total === 1 ? "1 ejecución" : `${datos.total} ejecuciones`}
            {paginas > 1 ? ` · página ${filtros.pagina} de ${paginas}` : ""}
          </p>
          {datos.ejecuciones.length === 0 ? (
            <p className="mt-3 rounded-xl border-2 border-dashed border-negro/40 p-6 text-center">No hay ejecuciones con estos filtros.</p>
          ) : (
            <ul className="mt-2 grid gap-2" data-testid="lista-ejecuciones">
              {datos.ejecuciones.map((e) => (
                <li key={e.id}>
                  <Link
                    href={`/${marca}/registro${consulta(filtros, { ejecucion: e.id })}`}
                    aria-current={e.id === ejecucionId ? "true" : undefined}
                    data-estado={e.estado}
                    className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 rounded-xl border-2 border-negro p-3 hover:bg-menta-claro aria-[current=true]:bg-menta-claro"
                  >
                    <span className="font-semibold">{NOMBRE_TIPO[e.tipo] ?? e.tipo}</span>
                    <Estado estado={e.estado} />
                    <span className="text-sm text-gris">
                      {fechaHoraCorta(e.iniciada_en)} · {duracion(e.duracion_ms)} · {e.pasos} pasos
                    </span>
                    <span className="text-right text-sm">
                      <span className="sr-only">Costo de modelos: </span>
                      {usd(e.costo_modelos_usd)}
                      {e.costo_medios_usd > 0 && <span className="block text-xs text-gris">+ medios {usd(e.costo_medios_usd)}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {paginas > 1 && (
            <nav aria-label="Páginas" className="mt-3 flex gap-2">
              {filtros.pagina > 1 && (
                <Link href={`/${marca}/registro${consulta({ ...filtros, pagina: filtros.pagina - 1 })}`} className="underline">
                  Anteriores
                </Link>
              )}
              {filtros.pagina < paginas && (
                <Link href={`/${marca}/registro${consulta({ ...filtros, pagina: filtros.pagina + 1 })}`} className="ml-auto underline">
                  Siguientes
                </Link>
              )}
            </nav>
          )}
        </section>

        <section aria-label="Detalle de la ejecución" data-testid="detalle-ejecucion">
          {ejecucionId && !abierta && <p className="rounded-xl border-2 border-negro p-4">Esa ejecución no existe.</p>}
          {!ejecucionId && (
            <p className="rounded-xl border-2 border-dashed border-negro/40 p-6 text-center text-sm text-gris">
              Abre una ejecución para ver sus pasos.
            </p>
          )}
          {abierta && (
            <div className="rounded-xl border-2 border-negro p-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl">{NOMBRE_TIPO[abierta.tipo] ?? abierta.tipo}</h2>
                <Estado estado={abierta.estado} />
                <Link href={`/${marca}/registro${consulta(filtros)}`} className="ml-auto text-sm underline">
                  Cerrar
                </Link>
              </div>
              <p className="mt-1 text-sm text-gris">
                {fechaHoraCorta(abierta.iniciada_en)} · {duracion(abierta.duracion_ms)}
              </p>
              {abierta.redes && abierta.redes.length > 0 && (
                <p className="mt-1 text-sm" data-testid="redes-ejecucion">
                  <span className="font-semibold">Redes:</span> {abierta.redes.map((r) => NOMBRE_RED[r] ?? r).join(", ")}
                </p>
              )}
              <p className="mt-2 text-sm" data-testid="total-ejecucion">
                {abierta.pasos_detalle.length} pasos · modelos <strong>{usd(abierta.costo_modelos_usd)}</strong>
                {abierta.costo_medios_usd > 0 && <> · medios <strong>{usd(abierta.costo_medios_usd)}</strong></>}
              </p>
              <ol className="mt-3 grid gap-2" data-testid="pasos">
                {abierta.pasos_detalle.map((p, i) => (
                  <li key={p.id} data-estado={p.estado} className="rounded-lg border border-negro/30 p-2 text-sm">
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold">
                        {i + 1}. {p.agente_nombre}
                      </span>
                      <span className="break-all text-gris">{p.modelo}</span>
                      {p.uso_respaldo && <span className="rounded bg-negro px-1.5 text-xs text-white">Respaldo</span>}
                      <span className="ml-auto" data-testid="costo-paso">
                        {usd(p.costo_usd, 5)}
                      </span>
                    </div>
                    <p className="text-xs text-gris">
                      {p.tokens_entrada ?? "—"} tokens de entrada · {p.tokens_salida ?? "—"} de salida · {duracion(p.duracion_ms)}
                      {p.estado !== "ok" ? ` · ${p.estado === "error" ? "con error" : "pensando"}` : ""}
                    </p>
                    {p.error && (
                      <p role="note" className="mt-1 font-semibold">
                        Error: {p.error}
                      </p>
                    )}
                    {p.entrada && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs underline">Entrada</summary>
                        <pre className="mt-1 max-h-64 overflow-auto rounded bg-menta-claro/50 p-2 text-xs whitespace-pre-wrap">{p.entrada}</pre>
                      </details>
                    )}
                    {p.salida && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs underline">Salida</summary>
                        <pre className="mt-1 max-h-64 overflow-auto rounded bg-menta-claro/50 p-2 text-xs whitespace-pre-wrap">{p.salida}</pre>
                      </details>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
