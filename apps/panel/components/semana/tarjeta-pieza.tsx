import Link from "next/link";
import { ESTADO_UI } from "@/lib/estados";
import type { PiezaSemana } from "@/lib/piezas";
import { NOMBRE_RED, SIGLA_RED } from "@/lib/redes";

export function TarjetaPieza({ pieza, href, abierta }: { pieza: PiezaSemana; href: string; abierta: boolean }) {
  const e = ESTADO_UI[pieza.estado] ?? ESTADO_UI.borrador;
  return (
    <Link
      href={href}
      scroll={false}
      data-testid="tarjeta-pieza"
      data-estado={pieza.estado}
      aria-current={abierta ? "true" : undefined}
      className={`block overflow-hidden rounded-xl border-2 bg-white p-2 text-sm transition hover:bg-menta-claro ${
        abierta ? "border-acento" : "border-negro/20"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="font-semibold tabular-nums" data-testid="hora">
          {pieza.hora}
        </span>
        <span
          className="rounded bg-negro px-1.5 text-[10px] font-bold leading-4 text-white"
          title={NOMBRE_RED[pieza.red] ?? pieza.red}
          aria-label={NOMBRE_RED[pieza.red] ?? pieza.red}
        >
          {SIGLA_RED[pieza.red] ?? pieza.red}
        </span>
        {pieza.alerta && (
          <span title={pieza.alerta} aria-label={`Alerta: ${pieza.alerta}`} data-testid="alerta">
            ⚠️
          </span>
        )}
      </div>
      <p className={`mt-1 break-words leading-snug ${e.tachada ? "text-gris line-through" : ""}`}>{pieza.resumen || "Sin texto"}</p>
      <p className="mt-1 flex items-center gap-1 text-xs text-gris">
        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: e.color }} />
        {e.etiqueta}
      </p>
    </Link>
  );
}
