// HU-22: Biblioteca. Pestañas Libro de marca, Mis fotos y Generado; filtros por tipo y mes;
// cuadrícula de a 40 y, con ?ver=id, el elemento abierto con sus piezas y acciones.
// HU-20: Subir foto, arriba.

import Link from "next/link";
import { notFound } from "next/navigation";
import { AccionesElemento } from "@/components/biblioteca/acciones";
import { SubirFoto } from "@/components/biblioteca/subir-foto";
import { esAudio, esVideo } from "@/lib/archivos";
import { detalleBiblioteca, leerConsulta, listarBiblioteca, TIPOS, type Consulta, type Origen } from "@/lib/biblioteca";
import { db } from "@/lib/db";
import { ErrorApi } from "@/lib/errores";
import { ESTADO_UI } from "@/lib/estados";
import { fechaCorta, fechaHoraCorta, usd } from "@/lib/formato";
import { esMarca } from "@/lib/marcas";
import { NOMBRE_RED } from "@/lib/redes";
import { redesParaFoto } from "@/lib/subidas";

const PESTANAS: { origen: Origen; nombre: string }[] = [
  { origen: "libro_marca", nombre: "Libro de marca" },
  { origen: "subida", nombre: "Mis fotos" },
  { origen: "generado", nombre: "Generado" },
];
const NOMBRE_TIPO: Record<string, string> = { imagen: "Imagen", video: "Video", voz: "Voz", musica: "Música" };
const NOMBRE_ORIGEN: Record<string, string> = { libro_marca: "Libro de marca", subida: "Foto subida", generado: "Generado" };
const VACIO: Record<Origen, string> = {
  libro_marca: "No hay imágenes del libro de marca. Cárgalas con npm run referencias:subir.",
  subida: "Todavía no subiste fotos. Pulsa Subir foto.",
  generado: "Todavía no hay medios generados con estos filtros.",
};
const campo = "rounded-lg border-2 border-negro bg-white px-2 py-1.5 text-sm";

function enlace(marca: string, c: Partial<Consulta>, ver?: string): string {
  const p = new URLSearchParams();
  if (c.origen && c.origen !== "libro_marca") p.set("origen", c.origen);
  if (c.tipo) p.set("tipo", c.tipo);
  if (c.mes) p.set("mes", c.mes);
  if (c.pagina && c.pagina > 1) p.set("pagina", String(c.pagina));
  if (ver) p.set("ver", ver);
  const q = p.toString();
  return `/${marca}/biblioteca${q ? `?${q}` : ""}`;
}

export default async function Biblioteca({ params, searchParams }: PageProps<"/[marca]/biblioteca">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const busqueda = await searchParams;
  const texto = (k: string) => (typeof busqueda[k] === "string" ? (busqueda[k] as string) : "");

  let consulta: Consulta;
  let filtroInvalido: string | null = null;
  try {
    consulta = leerConsulta(new URLSearchParams({ origen: texto("origen"), tipo: texto("tipo"), mes: texto("mes"), pagina: texto("pagina") }));
  } catch (e) {
    if (!(e instanceof ErrorApi)) throw e;
    consulta = { origen: "libro_marca", tipo: null, mes: null, pagina: 1 };
    filtroInvalido = e.message;
  }
  const ver = texto("ver") || undefined;

  const pool = db(marca);
  const [datos, redes, abierto] = await Promise.all([
    listarBiblioteca(pool, consulta),
    redesParaFoto(pool),
    ver ? detalleBiblioteca(pool, ver).catch(() => null) : null,
  ]);
  const paginas = Math.max(1, Math.ceil(datos.total / datos.por_pagina));
  const archivo = (id: string, mini = false) => `/api/${marca}/biblioteca/${id}/archivo${mini ? "?tam=mini" : ""}`;

  return (
    <div data-testid="biblioteca">
      <div className="flex flex-wrap items-start gap-3">
        <h1 className="mr-auto text-3xl">Biblioteca</h1>
      </div>
      <div className="mt-3">
        <SubirFoto marca={marca} redes={redes} />
      </div>

      <nav aria-label="Pestañas de la Biblioteca" className="mt-5 flex flex-wrap gap-2 border-b-2 border-negro pb-2">
        {PESTANAS.map((p) => (
          <Link
            key={p.origen}
            href={enlace(marca, { origen: p.origen, tipo: consulta.tipo, mes: consulta.mes })}
            aria-current={p.origen === consulta.origen ? "page" : undefined}
            className="rounded-full px-4 py-1.5 text-sm font-semibold hover:bg-menta-claro aria-[current=page]:bg-negro aria-[current=page]:text-white"
          >
            {p.nombre}
          </Link>
        ))}
      </nav>

      <form method="get" className="mt-3 flex flex-wrap items-end gap-3" aria-label="Filtros">
        {consulta.origen !== "libro_marca" && <input type="hidden" name="origen" value={consulta.origen} />}
        <label className="text-xs font-semibold">
          Tipo
          <select name="tipo" defaultValue={consulta.tipo ?? ""} className={`${campo} block`}>
            <option value="">Todos</option>
            {TIPOS.map((t) => (
              <option key={t} value={t}>
                {NOMBRE_TIPO[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold">
          Mes
          <input type="month" name="mes" defaultValue={consulta.mes ?? ""} className={`${campo} block`} />
        </label>
        <button type="submit" className="rounded-full bg-negro px-4 py-2 text-sm font-semibold text-white">
          Filtrar
        </button>
        <Link href={enlace(marca, { origen: consulta.origen })} className="py-2 text-sm underline">
          Quitar filtros
        </Link>
      </form>
      {filtroInvalido && (
        <p role="alert" className="mt-2 text-sm font-semibold">
          {filtroInvalido} Muestro todo.
        </p>
      )}

      <div className="mt-5 grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section aria-label="Elementos">
          <p className="text-sm text-gris">
            {datos.total === 1 ? "1 elemento" : `${datos.total} elementos`}
            {paginas > 1 ? ` · página ${consulta.pagina} de ${paginas}` : ""}
          </p>
          {datos.elementos.length === 0 ? (
            <p className="mt-3 rounded-xl border-2 border-dashed border-negro/40 p-6 text-center">{VACIO[consulta.origen]}</p>
          ) : (
            <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4" data-testid="cuadricula">
              {datos.elementos.map((e) => (
                <li key={e.id}>
                  <Link
                    href={enlace(marca, consulta, e.id)}
                    aria-current={e.id === ver ? "true" : undefined}
                    data-tipo={e.tipo}
                    className="block overflow-hidden rounded-xl border-2 border-negro hover:bg-menta-claro aria-[current=true]:bg-menta-claro"
                  >
                    <div className="flex aspect-square items-center justify-center bg-blanco p-1">
                      {e.tipo === "video" ? (
                        <video src={archivo(e.id)} preload="metadata" muted playsInline className="h-full w-full object-cover" aria-hidden />
                      ) : e.tipo === "voz" || e.tipo === "musica" ? (
                        <span className="font-titulo text-xl uppercase" aria-hidden>
                          {NOMBRE_TIPO[e.tipo]}
                        </span>
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={archivo(e.id, true)} alt="" loading="lazy" className="h-full w-full object-contain" />
                      )}
                    </div>
                    <div className="border-t-2 border-negro p-2">
                      <p className="line-clamp-2 text-sm font-semibold">{e.nombre}</p>
                      <p className="text-xs text-gris">
                        {e.origen === "generado" ? `${NOMBRE_TIPO[e.tipo]} · ${e.proveedor} · ${usd(e.costo_usd, 3)}` : fechaCorta(e.fecha)}
                        {e.archivada && " · Archivada"}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {paginas > 1 && (
            <nav aria-label="Páginas" className="mt-3 flex gap-2">
              {consulta.pagina > 1 && (
                <Link href={enlace(marca, { ...consulta, pagina: consulta.pagina - 1 })} className="underline">
                  Anteriores
                </Link>
              )}
              {consulta.pagina < paginas && (
                <Link href={enlace(marca, { ...consulta, pagina: consulta.pagina + 1 })} className="ml-auto underline">
                  Siguientes
                </Link>
              )}
            </nav>
          )}
        </section>

        <section aria-label="Elemento abierto" data-testid="elemento-abierto" className="lg:sticky lg:top-4 lg:self-start">
          {ver && !abierto && <p className="rounded-xl border-2 border-negro p-4">Ese elemento no está en la Biblioteca.</p>}
          {!ver && <p className="rounded-xl border-2 border-dashed border-negro/40 p-6 text-center text-sm">Abre un elemento para verlo en grande.</p>}
          {abierto && (
            <article className="grid gap-3 rounded-2xl border-2 border-negro p-4">
              <div className="flex justify-center rounded-xl bg-menta-claro p-2">
                {esVideo(abierto.archivo) ? (
                  <video src={archivo(abierto.id)} controls playsInline className="max-h-[28rem] rounded-lg" data-testid="reproductor" />
                ) : esAudio(abierto.archivo) ? (
                  <audio src={archivo(abierto.id)} controls preload="metadata" className="w-full" data-testid="reproductor-audio" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={archivo(abierto.id)} alt={abierto.nombre} className="max-h-[28rem] rounded-lg object-contain" />
                )}
              </div>
              <h2 className="text-lg break-words">{abierto.origen === "generado" ? NOMBRE_TIPO[abierto.tipo] : abierto.nombre}</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="font-semibold">Origen</dt>
                <dd>
                  {NOMBRE_ORIGEN[abierto.origen]}
                  {abierto.archivada && " · Archivada"}
                </dd>
                <dt className="font-semibold">Fecha</dt>
                <dd>{fechaHoraCorta(abierto.fecha)}</dd>
                {abierto.nota && (
                  <>
                    <dt className="font-semibold">Nota</dt>
                    <dd>{abierto.nota}</dd>
                  </>
                )}
                {abierto.origen === "generado" && (
                  <>
                    <dt className="font-semibold">Proveedor</dt>
                    <dd>{abierto.proveedor}</dd>
                    <dt className="font-semibold">Costo</dt>
                    <dd>{usd(abierto.costo_usd)}</dd>
                    {abierto.segundos != null && (
                      <>
                        <dt className="font-semibold">Duración</dt>
                        <dd>{abierto.segundos} s</dd>
                      </>
                    )}
                    <dt className="font-semibold">Prompt</dt>
                    <dd className="break-words">{abierto.nombre}</dd>
                  </>
                )}
              </dl>

              <div>
                <h3 className="text-sm font-semibold">Piezas que lo usan</h3>
                {abierto.piezas.length === 0 ? (
                  <p className="text-sm text-gris">Ninguna todavía.</p>
                ) : (
                  <ul className="mt-1 grid gap-1 text-sm" data-testid="piezas-que-usan">
                    {abierto.piezas.map((p) => (
                      <li key={p.id}>
                        <Link href={`/${marca}/pieza/${p.id}`} className="underline">
                          {p.idea || "Pieza sin idea"}
                        </Link>{" "}
                        <span className="text-gris">
                          · {NOMBRE_RED[p.red] ?? p.red} · {ESTADO_UI[p.estado]?.etiqueta ?? p.estado}
                          {p.programada_para && ` · ${fechaHoraCorta(new Date(p.programada_para).toISOString())}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {abierto.clase === "referencia" && <AccionesElemento marca={marca} id={abierto.id} archivada={abierto.archivada} redes={redes} />}
            </article>
          )}
        </section>
      </div>
    </div>
  );
}
