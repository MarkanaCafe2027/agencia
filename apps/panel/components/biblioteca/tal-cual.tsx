"use client";

// HU-21: «¿Para cuándo?» y «¿En qué red?» (o «Que la agencia decida»). Lo usan Subir foto con
// modo Usar tal cual y «Usar en una pieza nueva» de la Biblioteca.

import { NOMBRE_RED } from "@/lib/redes";

export interface ValorTalCual {
  fecha: string; // AAAA-MM-DDTHH:MM en hora de Lima (input datetime-local)
  red: string; // "" = que la agencia decida
}

const campo = "block w-full rounded-lg border-2 border-negro bg-white px-2 py-1.5 text-sm";

/** Mañana a las 8:00 en Lima. */
export function talCualInicial(ahora = new Date()): ValorTalCual {
  const manana = new Date(ahora.getTime() + 24 * 3600_000);
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(manana);
  return { fecha: `${dia}T08:00`, red: "" };
}

/** Lima no cambia de hora en el año: UTC-5. */
export function pedidoTalCual(v: ValorTalCual): { programada_para: string; red: string | null } {
  return { programada_para: `${v.fecha}:00-05:00`, red: v.red || null };
}

export function CamposTalCual({ valor, cambiar, redes }: { valor: ValorTalCual; cambiar: (v: ValorTalCual) => void; redes: string[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="campos-tal-cual">
      <label className="text-sm font-semibold">
        ¿Para cuándo?
        <input
          type="datetime-local"
          required
          value={valor.fecha}
          onChange={(e) => cambiar({ ...valor, fecha: e.target.value })}
          className={`${campo} mt-1`}
        />
      </label>
      <label className="text-sm font-semibold">
        ¿En qué red?
        <select value={valor.red} onChange={(e) => cambiar({ ...valor, red: e.target.value })} className={`${campo} mt-1`}>
          <option value="">Que la agencia decida</option>
          {redes.map((r) => (
            <option key={r} value={r}>
              {NOMBRE_RED[r] ?? r}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
