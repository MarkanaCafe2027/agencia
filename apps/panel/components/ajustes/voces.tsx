"use client";

// HU-31: Ajustes › Voces. Una fila por voz (clave, descripción, proveedor, voz y estilo) con el
// botón Escuchar muestra y el selector de voz del proveedor. La muestra se pide al worker y se
// guarda en caché: la segunda vez suena al instante (CA1).
// D170: «Mis voces» guarda los IDs de los proveedores (ElevenLabs usa códigos) con un nombre.
// Cada papel elige su voz por el nombre; la pantalla nunca muestra el ID de una voz guardada.

import { useEffect, useRef, useState } from "react";
import { llamarApi } from "@/lib/cliente";
import type { FilaVoz, Muestra, ProveedorVoz } from "@/lib/voces";
import { opcionesDeVoz, type VozGuardada } from "@/lib/voces-guardadas";

const NOMBRE_VOZ: Record<string, string> = { narradora: "Narradora", barista: "Barista", cliente: "Cliente" };
const campo = "w-full rounded-lg border-2 border-negro bg-white px-2 py-1.5 text-sm";
const boton = "rounded-full border-2 border-negro px-3 py-1.5 text-sm font-semibold disabled:opacity-50";
const ESPERA_MS = 1000;
const ESPERA_MAX_MS = 120_000;

function FilaDeVoz({
  marca,
  inicial,
  proveedores,
  guardadas,
  alCambiar,
}: {
  marca: string;
  inicial: FilaVoz;
  proveedores: ProveedorVoz[];
  guardadas: VozGuardada[];
  alCambiar: () => void;
}) {
  const [v, setV] = useState(inicial);
  const [proveedor, setProveedor] = useState(inicial.proveedor);
  const [vozId, setVozId] = useState(inicial.voz_id);
  const [estilo, setEstilo] = useState(inicial.estilo ?? "");
  const [estado, setEstado] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [muestra, setMuestra] = useState<Muestra>(inicial.muestra);
  const [ocupado, setOcupado] = useState(false);
  const audio = useRef<HTMLAudioElement>(null);
  const nombre = NOMBRE_VOZ[v.clave] ?? v.clave;
  const elegido = proveedores.find((p) => p.clave === proveedor);
  const opciones = opcionesDeVoz(elegido, guardadas, proveedor === v.proveedor ? v.voz_id : null);
  const cambiado = proveedor !== v.proveedor || vozId.trim() !== v.voz_id || (estilo.trim() || null) !== v.estilo;
  const nombreActual = guardadas.find((g) => g.proveedor === v.proveedor && g.voz_id === v.voz_id)?.nombre ?? v.nombre_voz;

  // Mientras se genera, se pregunta cada segundo; al llegar, suena.
  useEffect(() => {
    if (muestra.estado !== "generando") return;
    const desde = Date.now();
    const t = setInterval(async () => {
      try {
        const m = await llamarApi<Muestra>(`/api/${marca}/voces/${v.clave}/muestra`, "GET");
        if (m.estado !== "generando" || Date.now() - desde > ESPERA_MAX_MS) setMuestra(m);
      } catch (e) {
        setMuestra({ estado: "error", url: null, error: (e as Error).message });
      }
    }, ESPERA_MS);
    return () => clearInterval(t);
  }, [muestra.estado, marca, v.clave]);

  useEffect(() => {
    if (muestra.estado === "ok" && muestra.url && audio.current) void audio.current.play().catch(() => {});
  }, [muestra]);

  function cambiarProveedor(clave: string) {
    setProveedor(clave);
    // Con otro proveedor, la primera de sus voces (o ninguna, si no tiene).
    const primera = opcionesDeVoz(proveedores.find((p) => p.clave === clave), guardadas, clave === v.proveedor ? v.voz_id : null)[0];
    setVozId(clave === v.proveedor ? v.voz_id : (primera?.valor ?? ""));
  }

  async function guardar() {
    setOcupado(true);
    setEstado(null);
    try {
      const nueva = await llamarApi<FilaVoz>(`/api/${marca}/voces/${v.clave}`, "PATCH", { proveedor, voz_id: vozId, estilo });
      setV(nueva);
      setVozId(nueva.voz_id);
      setEstilo(nueva.estilo ?? "");
      setMuestra(nueva.muestra);
      setEstado({ tipo: "ok", texto: "Guardado. El siguiente video ya usa esta voz." });
      alCambiar();
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  async function escuchar() {
    if (muestra.estado === "ok" && muestra.url && audio.current) {
      audio.current.currentTime = 0;
      void audio.current.play().catch(() => {});
      return;
    }
    setOcupado(true);
    try {
      setMuestra(await llamarApi<Muestra>(`/api/${marca}/voces/${v.clave}/muestra`, "POST"));
    } catch (e) {
      setMuestra({ estado: "error", url: null, error: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <li data-testid={`voz-${v.clave}`} className="grid gap-3 rounded-xl border-2 border-negro p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="text-lg">{nombre}</h3>
        <span className="text-sm text-gris">{v.descripcion}</span>
        <button type="button" className={`${boton} ml-auto`} onClick={escuchar} disabled={ocupado || muestra.estado === "generando" || cambiado}>
          {muestra.estado === "generando" ? "Generando muestra…" : "Escuchar muestra"}
        </button>
      </div>
      <p className="text-sm" data-testid="voz-actual">
        Usa: <strong>{nombreActual ?? v.voz_id}</strong> · {v.proveedor_nombre}
      </p>
      {cambiado && <p className="text-sm text-gris">Guarda el cambio para escuchar la nueva voz.</p>}
      {muestra.url && <audio ref={audio} src={muestra.url} controls preload="none" className="w-full" aria-label={`Muestra de ${nombre}`} />}
      {muestra.estado === "error" && (
        <p role="alert" className="text-sm">
          No se pudo generar la muestra: {muestra.error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-semibold">
          Proveedor
          <select aria-label={`Proveedor de ${nombre}`} className={`mt-1 ${campo}`} value={proveedor} disabled={ocupado} onChange={(e) => cambiarProveedor(e.target.value)}>
            {proveedores.map((p) => (
              <option key={p.clave} value={p.clave}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          Voz
          <select
            aria-label={`Voz de ${nombre}`}
            className={`mt-1 ${campo}`}
            value={vozId}
            disabled={ocupado || !opciones.length}
            onChange={(e) => setVozId(e.target.value)}
          >
            {!opciones.length && <option value="">Agrega primero una voz en Mis voces</option>}
            {opciones.map((o) => (
              <option key={o.valor} value={o.valor}>
                {o.texto}
              </option>
            ))}
          </select>
        </label>
      </div>
      {elegido?.falta && <p className="text-sm text-gris">{elegido.falta}</p>}
      <label className="text-sm font-semibold">
        Estilo
        <textarea
          aria-label={`Estilo de ${nombre}`}
          className={`mt-1 ${campo}`}
          rows={2}
          maxLength={300}
          value={estilo}
          disabled={ocupado}
          onChange={(e) => setEstilo(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`${boton} bg-acento text-sobre-acento`} onClick={guardar} disabled={ocupado || !cambiado || !vozId}>
          Guardar voz
        </button>
        <span className="text-sm text-gris">Idioma: {v.idioma}</span>
        {estado && (
          <p role={estado.tipo === "error" ? "alert" : "status"} className="text-sm">
            {estado.texto}
          </p>
        )}
      </div>
    </li>
  );
}

function VozDeLaLista({ marca, voz, alCambiar }: { marca: string; voz: VozGuardada; alCambiar: (cambio: VozGuardada | { borrada: string }) => void }) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(voz.nombre);
  const [nota, setNota] = useState(voz.nota ?? "");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const papeles = voz.en_uso.map((c) => NOMBRE_VOZ[c] ?? c).join(", ");

  async function guardar() {
    setOcupado(true);
    setError(null);
    try {
      alCambiar(await llamarApi<VozGuardada>(`/api/${marca}/voces/guardadas/${voz.id}`, "PATCH", { nombre, nota }));
      setEditando(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function borrar() {
    setOcupado(true);
    setError(null);
    try {
      await llamarApi(`/api/${marca}/voces/guardadas/${voz.id}`, "DELETE");
      alCambiar({ borrada: voz.id });
    } catch (e) {
      setError((e as Error).message);
      setOcupado(false);
    }
  }

  return (
    <li data-testid="mi-voz" className="grid gap-2 rounded-lg border-2 border-negro p-3 text-sm">
      {editando ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="font-semibold">
            Nombre
            <input aria-label={`Nombre de ${voz.nombre}`} className={`mt-1 ${campo}`} maxLength={80} value={nombre} onChange={(e) => setNombre(e.target.value)} />
          </label>
          <label className="font-semibold">
            Nota (opcional)
            <input aria-label={`Nota de ${voz.nombre}`} className={`mt-1 ${campo}`} maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} />
          </label>
        </div>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-2">
          <strong>{voz.nombre}</strong>
          <span className="text-gris">{voz.proveedor_nombre}</span>
          {papeles && <span className="rounded-full border-2 border-negro px-2 text-xs font-semibold">En uso: {papeles}</span>}
          {voz.nota && <span className="basis-full text-gris">{voz.nota}</span>}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {editando ? (
          <>
            <button type="button" className={`${boton} bg-acento text-sobre-acento`} onClick={guardar} disabled={ocupado || !nombre.trim()}>
              Guardar
            </button>
            <button type="button" className={boton} onClick={() => (setEditando(false), setNombre(voz.nombre), setNota(voz.nota ?? ""))} disabled={ocupado}>
              Cancelar
            </button>
          </>
        ) : (
          <>
            <button type="button" className={boton} onClick={() => setEditando(true)} disabled={ocupado}>
              Renombrar
            </button>
            <button
              type="button"
              className={boton}
              onClick={borrar}
              disabled={ocupado || voz.en_uso.length > 0}
              title={papeles ? `La usa: ${papeles}. Cámbiala ahí antes de borrarla.` : undefined}
            >
              Borrar
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="font-semibold">
          {error}
        </p>
      )}
    </li>
  );
}

function MisVoces({
  marca,
  proveedores,
  guardadas,
  setGuardadas,
}: {
  marca: string;
  proveedores: ProveedorVoz[];
  guardadas: VozGuardada[];
  setGuardadas: (f: (ya: VozGuardada[]) => VozGuardada[]) => void;
}) {
  const [proveedor, setProveedor] = useState(proveedores.find((p) => p.clave === "elevenlabs")?.clave ?? proveedores[0]?.clave ?? "");
  const [vozId, setVozId] = useState("");
  const [nombre, setNombre] = useState("");
  const [nota, setNota] = useState("");
  const [estado, setEstado] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const ordenar = (lista: VozGuardada[]) => [...lista].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  async function agregar() {
    setOcupado(true);
    setEstado(null);
    try {
      const nueva = await llamarApi<VozGuardada>(`/api/${marca}/voces/guardadas`, "POST", { proveedor, voz_id: vozId, nombre, ...(nota.trim() ? { nota } : {}) });
      setGuardadas((ya) => ordenar([...ya, nueva]));
      setVozId("");
      setNombre("");
      setNota("");
      setEstado({ tipo: "ok", texto: `«${nueva.nombre}» quedó en Mis voces. Ya puedes elegirla en cada papel.` });
    } catch (e) {
      setEstado({ tipo: "error", texto: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section aria-labelledby="titulo-mis-voces" data-testid="mis-voces" className="mt-6 grid gap-3 rounded-xl border-2 border-negro p-4">
      <h3 id="titulo-mis-voces" className="text-lg">
        Mis voces
      </h3>
      <p className="text-sm text-gris">
        Guarda aquí las voces de tus proveedores con un nombre que reconozcas, por ejemplo las voces clonadas en ElevenLabs. En cada papel las eliges por su
        nombre. Usa una voz real solo con el permiso de esa persona.
      </p>
      {guardadas.length > 0 ? (
        <ul className="grid gap-2">
          {guardadas.map((g) => (
            <VozDeLaLista
              key={g.id}
              marca={marca}
              voz={g}
              alCambiar={(c) => setGuardadas((ya) => ("borrada" in c ? ya.filter((x) => x.id !== c.borrada) : ordenar(ya.map((x) => (x.id === c.id ? c : x)))))}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm">Todavía no guardaste ninguna voz.</p>
      )}
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="text-sm font-semibold">Agregar una voz</legend>
        <label className="text-sm font-semibold">
          Nombre
          <input aria-label="Nombre de la voz nueva" className={`mt-1 ${campo}`} maxLength={80} placeholder="Por ejemplo: Voz de Ana" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="text-sm font-semibold">
          Proveedor
          <select aria-label="Proveedor de la voz nueva" className={`mt-1 ${campo}`} value={proveedor} onChange={(e) => setProveedor(e.target.value)}>
            {proveedores.map((p) => (
              <option key={p.clave} value={p.clave}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-semibold">
          ID de la voz en el proveedor
          <input
            aria-label="ID de la voz nueva"
            className={`mt-1 ${campo}`}
            maxLength={100}
            autoComplete="off"
            placeholder={proveedor === "elevenlabs" ? "El ID que muestra ElevenLabs" : "El nombre de la voz"}
            value={vozId}
            onChange={(e) => setVozId(e.target.value)}
          />
        </label>
        <label className="text-sm font-semibold">
          Nota (opcional)
          <input aria-label="Nota de la voz nueva" className={`mt-1 ${campo}`} maxLength={200} placeholder="Cuándo usarla" value={nota} onChange={(e) => setNota(e.target.value)} />
        </label>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={`${boton} bg-acento text-sobre-acento`} onClick={agregar} disabled={ocupado || !nombre.trim() || !vozId.trim()}>
          Guardar en Mis voces
        </button>
        {estado && (
          <p role={estado.tipo === "error" ? "alert" : "status"} className="text-sm">
            {estado.texto}
          </p>
        )}
      </div>
    </section>
  );
}

/** D172: «Grabo yo las voces». Con la opción activa, el plan no genera voces con IA. */
function VocesPropias({ marca, inicial }: { marca: string; inicial: boolean }) {
  const [activo, setActivo] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cambiar() {
    setOcupado(true);
    setError(null);
    try {
      const r = await llamarApi<{ activo: boolean }>(`/api/${marca}/voces/propias`, "PATCH", { activo: !activo });
      setActivo(r.activo);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mt-4 grid gap-2 rounded-xl border-2 border-negro p-4" data-testid="voces-propias">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={activo}
          aria-label="Grabo yo las voces"
          disabled={ocupado}
          onClick={cambiar}
          className={`flex items-center gap-2 rounded-full border-2 border-negro px-3 py-1 text-sm font-semibold disabled:opacity-60 ${activo ? "bg-acento text-sobre-acento" : "bg-white"}`}
        >
          <span aria-hidden className={`inline-block h-3 w-3 rounded-full border-2 border-negro ${activo ? "bg-negro" : "bg-white"}`} />
          Grabo yo las voces: {activo ? "sí" : "no"}
        </button>
      </div>
      <p className="text-sm text-gris">
        {activo
          ? "Los videos del plan salen sin voz de IA y con el aviso «Falta grabar tu voz». En cada pieza, usa «Grabar mi voz» con el texto de cada línea y luego «Montar con mi voz»."
          : "Las voces de los videos las hace la IA con las voces de abajo. Igual puedes grabar tu voz en cualquier pieza con «Grabar mi voz»."}
      </p>
      {error && (
        <p role="alert" className="text-sm font-semibold">
          {error}
        </p>
      )}
    </div>
  );
}

export function Voces({
  marca,
  voces,
  proveedores,
  guardadas: iniciales = [],
  vocesPropias = false,
}: {
  marca: string;
  voces: FilaVoz[];
  proveedores: ProveedorVoz[];
  guardadas?: VozGuardada[];
  vocesPropias?: boolean;
}) {
  const [guardadas, setGuardadas] = useState(iniciales);

  // Al cambiar la voz de un papel, se actualiza «En uso» de Mis voces.
  async function refrescar() {
    try {
      const r = await llamarApi<{ guardadas: VozGuardada[] }>(`/api/${marca}/voces/guardadas`, "GET");
      setGuardadas(r.guardadas);
    } catch {
      // Si falla, la lista queda como estaba: es solo el aviso de «En uso».
    }
  }

  return (
    <section aria-labelledby="titulo-voces">
      <h2 id="titulo-voces" className="text-2xl">
        Voces
      </h2>
      <p className="mt-1 text-sm text-gris">
        Las voces de tus videos. La muestra dice una frase de Markana y cuenta en el gasto de voz del mes; la segunda vez suena al instante.
      </p>
      <VocesPropias marca={marca} inicial={vocesPropias} />
      <ul className="mt-4 grid gap-4">
        {voces.map((v) => (
          <FilaDeVoz key={v.clave} marca={marca} inicial={v} proveedores={proveedores} guardadas={guardadas} alCambiar={refrescar} />
        ))}
      </ul>
      <MisVoces marca={marca} proveedores={proveedores} guardadas={guardadas} setGuardadas={setGuardadas} />
    </section>
  );
}
