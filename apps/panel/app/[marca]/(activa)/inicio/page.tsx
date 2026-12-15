import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { datosInicio, MENSAJE_SIN_PLAN } from "@/lib/inicio";
import { esMarca } from "@/lib/marcas";

const NOMBRE_RED: Record<string, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  google_business: "Google",
  web: "Web",
  linkedin: "LinkedIn",
};

const hora = (iso: string) =>
  new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    weekday: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

const usd = (n: number) => `US$${n.toFixed(2)}`;

function Tarjeta({ titulo, href, prueba, children }: { titulo: string; href: string; prueba: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      data-testid={prueba}
      className="block rounded-2xl border-2 border-negro bg-white p-5 transition hover:bg-menta-claro"
    >
      <h2 className="text-lg">{titulo}</h2>
      <div className="mt-2">{children}</div>
    </Link>
  );
}

const Numero = ({ valor }: { valor: number }) => <p className="text-4xl font-bold">{valor}</p>;

const TITULO_AVISO: Record<string, string> = { fecha_clave: "Fecha clave", calendario: "Calendario" };

export default async function Inicio({ params }: PageProps<"/[marca]/inicio">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const d = await datosInicio(db(marca), marca);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Inicio</h1>

      {!d.hay_plan && (
        <p className="rounded-xl bg-menta-claro p-4" data-testid="sin-plan">
          {MENSAJE_SIN_PLAN}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Tarjeta titulo="Por revisar" href={`/${marca}/semana?estado=borrador`} prueba="tarjeta-por-revisar">
          <Numero valor={d.por_revisar} />
          <p className="text-sm text-gris">Borradores de esta semana y la siguiente</p>
        </Tarjeta>

        <Tarjeta
          titulo="Próximas publicaciones"
          href={d.proximas[0] ? `/${marca}/pieza/${d.proximas[0].id}` : `/${marca}/semana?estado=aprobada`}
          prueba="tarjeta-proximas"
        >
          {d.proximas.length === 0 ? (
            <p className="text-sm text-gris">Nada aprobado todavía</p>
          ) : (
            <ol className="space-y-1 text-sm">
              {d.proximas.map((p) => (
                <li key={p.id} data-testid="proxima">
                  <span className="font-semibold">{hora(p.programada_para)}</span> · {NOMBRE_RED[p.red] ?? p.red}{" "}
                  {p.handle}
                </li>
              ))}
            </ol>
          )}
        </Tarjeta>

        <Tarjeta titulo="Paquetes pendientes" href={`/${marca}/publicar`} prueba="tarjeta-paquetes">
          <Numero valor={d.paquetes_pendientes} />
          <p className="text-sm text-gris">Para publicar a mano; ya es la hora</p>
        </Tarjeta>

        <Tarjeta titulo="Gasto del mes" href={`/${marca}/registro`} prueba="tarjeta-gasto">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
            <dt>Modelos</dt>
            <dd className="font-semibold" data-testid="gasto-modelos">
              {usd(d.gasto_mes.modelos_usd)}
            </dd>
            <dt>Medios</dt>
            <dd className="font-semibold" data-testid="gasto-medios">
              {usd(d.gasto_mes.medios_usd)}
              <span className="font-normal text-gris">
                {d.gasto_mes.limite_medios_usd == null
                  ? " · sin límite aún"
                  : ` de ${usd(d.gasto_mes.limite_medios_usd)}`}
              </span>
            </dd>
          </dl>
        </Tarjeta>

        <Tarjeta titulo="Alternativas en curso" href={`/${marca}/semana?estado=rehaciendo`} prueba="tarjeta-alternativas">
          <Numero valor={d.alternativas_en_curso} />
          <p className="text-sm text-gris">Piezas que los agentes están rehaciendo</p>
        </Tarjeta>
      </div>

      <section aria-labelledby="titulo-avisos">
        <h2 id="titulo-avisos" className="text-xl">
          Avisos
        </h2>
        {d.avisos.length === 0 ? (
          <p className="mt-2 text-sm text-gris">Sin avisos. Todo en orden.</p>
        ) : (
          <ul className="mt-2 divide-y divide-negro/15 rounded-xl border-2 border-negro" data-testid="avisos">
            {d.avisos.map((a, i) => (
              <li key={i} className="flex flex-wrap items-baseline gap-x-3 p-3 text-sm">
                <span className="font-semibold">{TITULO_AVISO[a.tipo] ?? "Error"}</span>
                {a.enlace ? (
                  <Link href={a.enlace} className="underline">
                    {a.mensaje}
                  </Link>
                ) : (
                  <span>{a.mensaje}</span>
                )}
                <span className="ml-auto text-gris">{a.tipo === "fecha_clave" || a.tipo === "calendario" ? a.fecha : hora(a.fecha)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
