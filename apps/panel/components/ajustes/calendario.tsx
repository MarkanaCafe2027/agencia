"use client";

// HU-17: Ajustes › Calendario. Vista de mes y vista de lista de las fechas clave, con su tipo
// (color y palabra), relevancia, distrito si es local e idea base. Agregar o editar una fecha, y
// Repetir cada año crea también la del año siguiente.

import { COLOR } from "@agencia/estilo";
import { useCallback, useEffect, useRef, useState } from "react";
import { llamarApi } from "@/lib/cliente";
import { TIPOS_FECHA, type Distrito, type FechaClave } from "@/lib/contexto";
import { lunesDe, sumarDias } from "@/lib/hora";

const campo = "rounded-lg border-2 border-negro bg-white px-2 py-1 text-sm";

export const TIPO_FECHA: Record<string, { nombre: string; color: string }> = {
  feriado: { nombre: "Feriado", color: COLOR.verdeOscuro },
  comercial: { nombre: "Comercial", color: COLOR.verdeMarkana },
  local: { nombre: "Local", color: COLOR.celeste },
  marca: { nombre: "Marca", color: COLOR.verdeMenta },
  empresa: { nombre: "Empresa", color: COLOR.negro },
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sá", "Do"];

const finDeMes = (mes: string) => {
  const [a, m] = mes.split("-").map(Number);
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, "0")}`;
};
const moverMes = (mes: string, n: number) => {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`;

function Tipo({ tipo }: { tipo: string }) {
  const t = TIPO_FECHA[tipo] ?? { nombre: tipo, color: COLOR.negro };
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs">
      <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-negro/40" style={{ background: t.color }} />
      {t.nombre}
    </span>
  );
}

interface Formulario {
  id: string | null;
  fecha: string;
  nombre: string;
  tipo: string;
  relevancia: number;
  distrito_id: string;
  idea_base: string;
  repetir: boolean;
}
const vacio = (fecha: string): Formulario => ({ id: null, fecha, nombre: "", tipo: "comercial", relevancia: 3, distrito_id: "", idea_base: "", repetir: false });

export function Calendario({ marca, mesInicial, inicial, distritos }: { marca: string; mesInicial: string; inicial: FechaClave[]; distritos: Distrito[] }) {
  const [mes, setMes] = useState(mesInicial);
  const [fechas, setFechas] = useState(inicial);
  const [vista, setVista] = useState<"mes" | "lista">("mes");
  const [form, setForm] = useState<Formulario>(() => vacio(`${mesInicial}-01`));
  const [estado, setEstado] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  const cargar = useCallback(
    async (m: string) => {
      try {
        setFechas(await llamarApi<FechaClave[]>(`/api/${marca}/fechas?desde=${m}-01&hasta=${finDeMes(m)}`, "GET"));
      } catch (e) {
        setEstado({ tipo: "error", texto: (e as Error).message });
      }
    },
    [marca],
  );
  // El mes inicial llega del servidor; cada cambio de mes (también volver a ese) se carga de la API.
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    cargar(mes);
  }, [mes, cargar]);

  const poner = (c: Partial<Formulario>) => setForm((f) => ({ ...f, ...c }));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setEstado(null);
    const cuerpo = {
      fecha: form.fecha,
      nombre: form.nombre.trim(),
      tipo: form.tipo,
      relevancia: form.relevancia,
      distrito_id: form.distrito_id || null,
      idea_base: form.idea_base.trim() || null,
    };
    try {
      if (form.id) {
        await llamarApi(`/api/${marca}/fechas/${form.id}`, "PATCH", cuerpo);
        setEstado({ tipo: "ok", texto: `«${cuerpo.nombre}» guardada.` });
      } else {
        const creadas = await llamarApi<FechaClave[]>(`/api/${marca}/fechas`, "POST", { ...cuerpo, repetir_cada_anio: form.repetir });
        setEstado({ tipo: "ok", texto: creadas.length > 1 ? `«${cuerpo.nombre}» agregada, también el ${creadas[1].fecha}.` : `«${cuerpo.nombre}» agregada.` });
      }
      setForm(vacio(form.fecha));
      const m = form.fecha.slice(0, 7);
      if (m !== mes) setMes(m);
      else await cargar(m);
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    }
  }

  async function quitar(f: FechaClave) {
    setEstado(null);
    try {
      await llamarApi(`/api/${marca}/fechas/${f.id}`, "DELETE");
      setFechas((l) => l.filter((x) => x.id !== f.id));
      setEstado({ tipo: "ok", texto: `«${f.nombre}» quitada.` });
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    }
  }

  const editar = (f: FechaClave) =>
    setForm({ id: f.id, fecha: f.fecha, nombre: f.nombre, tipo: f.tipo, relevancia: f.relevancia, distrito_id: f.distrito_id ?? "", idea_base: f.idea_base ?? "", repetir: false });

  // Semanas del mes, de lunes a domingo.
  const dias: string[] = [];
  for (let d = lunesDe(`${mes}-01`); d <= finDeMes(mes) || dias.length % 7 !== 0; d = sumarDias(d, 1)) dias.push(d);

  return (
    <section aria-labelledby="titulo-calendario" data-testid="ajustes-calendario">
      <h2 id="titulo-calendario" className="text-xl">
        Calendario
      </h2>
      <p className="mt-1 text-sm text-gris">Feriados, fechas comerciales, locales, de marca y de empresas. El plan usa las de los próximos 14 días.</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setMes(moverMes(mes, -1))} aria-label="Mes anterior" className="rounded-full border-2 border-negro px-3">
          ‹
        </button>
        <span className="min-w-40 text-center font-semibold first-letter:uppercase" data-testid="mes-calendario">
          {nombreMes(mes)}
        </span>
        <button type="button" onClick={() => setMes(moverMes(mes, 1))} aria-label="Mes siguiente" className="rounded-full border-2 border-negro px-3">
          ›
        </button>
        <div role="group" aria-label="Vista" className="ml-auto flex gap-1">
          {(["mes", "lista"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={vista === v} onClick={() => setVista(v)} className={`rounded-full border-2 border-negro px-3 py-0.5 text-sm ${vista === v ? "bg-negro text-white" : ""}`}>
              {v === "mes" ? "Mes" : "Lista"}
            </button>
          ))}
        </div>
      </div>

      {vista === "mes" ? (
        <div className="mt-3 grid grid-cols-7 gap-px overflow-hidden rounded-xl border-2 border-negro/15 bg-negro/15 text-xs" data-testid="vista-mes">
          {DIAS.map((d) => (
            <div key={d} className="bg-white p-1 text-center font-semibold">
              {d}
            </div>
          ))}
          {dias.map((d) => {
            const delDia = fechas.filter((f) => f.fecha === d);
            return (
              <div key={d} data-dia={d} className={`min-h-16 min-w-0 bg-white p-1 ${d.slice(0, 7) === mes ? "" : "text-gris"}`}>
                <span className="tabular-nums">{Number(d.slice(8))}</span>
                {delDia.map((f) => (
                  <button key={f.id} type="button" onClick={() => editar(f)} title={f.nombre} className="mt-0.5 flex w-full min-w-0 items-center gap-1 text-left">
                    <span aria-hidden className="h-2 w-2 shrink-0 rounded-full ring-1 ring-negro/40" style={{ background: (TIPO_FECHA[f.tipo] ?? TIPO_FECHA.empresa).color }} />
                    <span className="truncate">{f.nombre}</span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-negro/15" data-testid="vista-lista">
          {fechas.length === 0 && <li className="py-2 text-sm text-gris">No hay fechas este mes.</li>}
          {fechas.map((f) => (
            <li key={f.id} data-testid="fecha-clave" className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-sm">
              <span className="tabular-nums font-semibold">{f.fecha}</span>
              <span>{f.nombre}</span>
              <Tipo tipo={f.tipo} />
              <span className="text-gris" aria-label={`Relevancia ${f.relevancia} de 5`}>
                {"★".repeat(f.relevancia)}
              </span>
              {f.distrito && <span className="text-gris">· {f.distrito}</span>}
              {f.idea_base && <span className="basis-full text-gris">{f.idea_base}</span>}
              <span className="ml-auto flex gap-2">
                <button type="button" onClick={() => editar(f)} className="underline">
                  Editar
                </button>
                <button type="button" onClick={() => quitar(f)} className="underline">
                  Quitar
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={guardar} className="mt-4 grid gap-3 rounded-xl border-2 border-negro/15 p-3 sm:grid-cols-2" data-testid="form-fecha">
        <h3 className="text-sm sm:col-span-2">{form.id ? "Editar fecha" : "Agregar fecha"}</h3>
        <label className="block text-sm">
          Fecha
          <input type="date" required value={form.fecha} onChange={(e) => poner({ fecha: e.target.value })} className={`${campo} mt-1 block w-full`} />
        </label>
        <label className="block text-sm">
          Nombre
          <input required value={form.nombre} maxLength={120} onChange={(e) => poner({ nombre: e.target.value })} className={`${campo} mt-1 block w-full`} />
        </label>
        <label className="block text-sm">
          Tipo
          <select value={form.tipo} onChange={(e) => poner({ tipo: e.target.value })} className={`${campo} mt-1 block w-full`}>
            {TIPOS_FECHA.map((t) => (
              <option key={t} value={t}>
                {TIPO_FECHA[t].nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Relevancia (1 a 5)
          <select value={form.relevancia} onChange={(e) => poner({ relevancia: Number(e.target.value) })} className={`${campo} mt-1 block w-full`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Distrito {form.tipo === "local" ? "(obligatorio)" : "(solo si es local)"}
          <select value={form.distrito_id} onChange={(e) => poner({ distrito_id: e.target.value })} className={`${campo} mt-1 block w-full`}>
            <option value="">Todo Lima</option>
            {distritos.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
                {d.activo ? "" : " (inactivo)"}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          Idea base (cómo conecta con Markana)
          <input value={form.idea_base} maxLength={500} onChange={(e) => poner({ idea_base: e.target.value })} className={`${campo} mt-1 block w-full`} />
        </label>
        {!form.id && (
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={form.repetir} onChange={(e) => poner({ repetir: e.target.checked })} className="h-4 w-4 accent-negro" />
            Repetir cada año (crea también la del año siguiente)
          </label>
        )}
        <div className="flex gap-2 sm:col-span-2">
          <button type="submit" className="rounded-full bg-acento px-4 py-1.5 font-semibold text-sobre-acento">
            {form.id ? "Guardar fecha" : "Agregar fecha"}
          </button>
          {form.id && (
            <button type="button" onClick={() => setForm(vacio(form.fecha))} className="rounded-full border-2 border-negro px-4 py-1.5">
              Cancelar
            </button>
          )}
        </div>
      </form>
      {estado && (
        <p role={estado.tipo === "error" ? "alert" : "status"} className="mt-2 text-sm">
          {estado.texto}
        </p>
      )}
    </section>
  );
}
