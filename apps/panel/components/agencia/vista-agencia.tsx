"use client";

// HU-32: pantalla Agencia de Marketing. Barra con la ejecución y el tiempo, la sala en 3D (o la
// lista si no hay WebGL), el equipo con su estado, el panel lateral del agente elegido y la
// repetición de una ejecución pasada a 10x. Se mantiene al día con el canal en vivo.
// J2 (D162): también sigue los medios (imagen, video, voz y música) en «Medios en curso».

import { TINTA } from "@agencia/estilo";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { DetallePaso, FotoAgencia } from "@/lib/agencia";
import { llamarApi } from "@/lib/cliente";
import { suscribirEnVivo, type EventoCliente } from "@/lib/en-vivo-cliente";
import { duracion, fechaHoraCorta, usd } from "@/lib/formato";
import { NOMBRE_ESTADO_EJECUCION, NOMBRE_TIPO } from "@/lib/nombres";
import {
  aplicarMedio,
  aplicarPaso,
  COLOR_ESTADO,
  estadosDeAgentes,
  NOMBRE_ESTADO,
  programaMedios,
  programaRepeticion,
  transcurrido,
} from "@/lib/vista-agencia";
import { MediosEnCurso } from "./medios-en-curso";

const AgenciaMarketing = dynamic(() => import("./AgenciaMarketing"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-gris">Cargando la sala…</div>,
});

export const VELOCIDAD_REPETICION = 10;

function hayWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

type Modo = { tipo: "vivo" } | { tipo: "repitiendo"; id: string } | { tipo: "repetida"; id: string };

export function VistaAgencia({ marca, inicial }: { marca: string; inicial: FotoAgencia }) {
  const [foto, setFoto] = useState(inicial);
  const [modo, setModo] = useState<Modo>({ tipo: "vivo" });
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [elegido, setElegido] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<DetallePaso | null>(null);
  const [ahora, setAhora] = useState(inicial.ahora);
  const [aRepetir, setARepetir] = useState(inicial.recientes.find((e) => e.estado !== "en_curso")?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  const modoRef = useRef(modo);
  modoRef.current = modo;
  const fotoRef = useRef(foto);
  fotoRef.current = foto;
  const cargando = useRef(false);
  const pendientes = useRef<EventoCliente[]>([]);
  const relojes = useRef<ReturnType<typeof setTimeout>[]>([]);
  const panel = useRef<HTMLElement>(null);

  /** Elegir un agente; en pantallas angostas, baja hasta el panel con su detalle. */
  const elegir = useCallback((clave: string) => {
    setElegido(clave);
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }, []);

  useEffect(() => setWebgl(hayWebGL()), []);

  // Reloj de la barra superior.
  useEffect(() => {
    const id = setInterval(() => setAhora(new Date().toISOString()), 1000);
    return () => clearInterval(id);
  }, []);

  const aplicar = useCallback((f: FotoAgencia, e: EventoCliente): FotoAgencia | null => {
    if (e.tipo === "paso") return aplicarPaso(f, e.datos, new Date().toISOString());
    if (e.tipo === "medio") return aplicarMedio(f, e.datos);
    if (e.tipo === "ejecucion") {
      if (f.ejecucion?.id === e.datos.id) {
        const terminada = e.datos.estado === "en_curso" ? null : new Date().toISOString();
        return { ...f, ejecucion: { ...f.ejecucion, estado: e.datos.estado, terminada_en: terminada } };
      }
      return e.datos.estado === "en_curso" ? null : f;
    }
    return f;
  }, []);

  /** Pide la foto actual y le aplica los eventos que llegaron mientras tanto. */
  const recargar = useCallback(async () => {
    if (cargando.current) return;
    cargando.current = true;
    try {
      let nueva = await llamarApi<FotoAgencia>(`/api/${marca}/agencia`, "GET");
      for (const e of pendientes.current.splice(0)) nueva = aplicar(nueva, e) ?? nueva;
      if (modoRef.current.tipo === "vivo") {
        fotoRef.current = nueva;
        setFoto(nueva);
      }
      else setFoto((f) => ({ ...f, recientes: nueva.recientes }));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      cargando.current = false;
    }
  }, [marca, aplicar]);

  useEffect(
    () =>
      suscribirEnVivo(marca, (e) => {
        if (e.tipo === "aviso") return;
        if (e.tipo === "abierto") return void recargar();
        if (modoRef.current.tipo !== "vivo") {
          if (e.tipo === "ejecucion") void recargar(); // actualiza la lista de recientes
          return;
        }
        if (cargando.current) {
          pendientes.current.push(e);
          return;
        }
        const n = aplicar(fotoRef.current, e);
        if (!n) return void recargar(); // es de otra ejecución: se pide la foto nueva
        fotoRef.current = n;
        setFoto(n);
      }),
    [marca, recargar, aplicar],
  );

  const estados = useMemo(() => estadosDeAgentes(foto.agentes, foto.pasos, foto.medios), [foto.agentes, foto.pasos, foto.medios]);
  const pasoElegido = elegido ? (estados.get(elegido)?.pasoId ?? null) : null;
  const estadoPasoElegido = pasoElegido ? foto.pasos.find((p) => p.id === pasoElegido)?.estado : undefined;

  // Detalle del agente elegido: se vuelve a pedir cuando su paso cambia.
  useEffect(() => {
    if (!pasoElegido) {
      setDetalle(null);
      return;
    }
    let vigente = true;
    llamarApi<DetallePaso>(`/api/${marca}/pasos/${pasoElegido}`, "GET")
      .then((d) => vigente && setDetalle(d))
      .catch(() => vigente && setDetalle(null));
    return () => {
      vigente = false;
    };
  }, [marca, pasoElegido, estadoPasoElegido]);

  const pararRepeticion = () => {
    relojes.current.forEach(clearTimeout);
    relojes.current = [];
  };
  useEffect(() => pararRepeticion, []);

  async function repetir() {
    if (!aRepetir) return;
    pararRepeticion();
    setError(null);
    try {
      const f = await llamarApi<FotoAgencia>(`/api/${marca}/agencia?ejecucion=${aRepetir}`, "GET");
      const programa = programaRepeticion(f.ejecucion!, f.pasos, VELOCIDAD_REPETICION);
      const deMedios = programaMedios(f.ejecucion!, f.medios, VELOCIDAD_REPETICION);
      setModo({ tipo: "repitiendo", id: aRepetir });
      setFoto({ ...f, pasos: [], medios: [] });
      for (const m of deMedios) {
        relojes.current.push(
          setTimeout(() => {
            setFoto((x) => {
              const existe = x.medios.some((y) => y.id === m.medio.id);
              return { ...x, medios: existe ? x.medios.map((y) => (y.id === m.medio.id ? m.medio : y)) : [...x.medios, m.medio] };
            });
          }, m.en),
        );
      }
      for (const m of programa) {
        relojes.current.push(
          setTimeout(() => {
            setFoto((x) => {
              const existe = x.pasos.some((p) => p.id === m.paso.id);
              return { ...x, pasos: existe ? x.pasos.map((p) => (p.id === m.paso.id ? m.paso : p)) : [...x.pasos, m.paso] };
            });
          }, m.en),
        );
      }
      const fin = Math.max(programa.length ? programa[programa.length - 1].en : 0, deMedios.length ? deMedios[deMedios.length - 1].en : 0);
      relojes.current.push(setTimeout(() => setModo({ tipo: "repetida", id: aRepetir }), fin + 50));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function volverEnVivo() {
    pararRepeticion();
    setModo({ tipo: "vivo" });
    modoRef.current = { tipo: "vivo" };
    void recargar();
  }

  const e = foto.ejecucion;
  const animada = modo.tipo === "repitiendo" || [...estados.values()].some((x) => x.estado === "pensando" || x.estado === "generando");
  const elegidoAgente = foto.agentes.find((a) => a.clave === elegido) ?? null;

  return (
    <div data-testid="agencia" data-modo={modo.tipo}>
      {/* Barra superior: la ejecución que se mira */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border-2 border-negro p-3" data-testid="barra-ejecucion">
        {e ? (
          <p className="text-sm">
            <span className="font-semibold">
              {modo.tipo === "vivo" ? (e.estado === "en_curso" ? "En curso" : "Última ejecución") : "Repetición"}:
            </span>{" "}
            {NOMBRE_TIPO[e.tipo] ?? e.tipo} · {NOMBRE_ESTADO_EJECUCION[e.estado] ?? e.estado} ·{" "}
            <span data-testid="tiempo">
              {modo.tipo === "vivo" && e.estado === "en_curso"
                ? transcurrido(e.iniciada_en, ahora)
                : e.terminada_en
                  ? transcurrido(e.iniciada_en, e.terminada_en)
                  : fechaHoraCorta(e.iniciada_en)}
            </span>
            {modo.tipo === "repitiendo" && <span className="ml-2 rounded bg-negro px-1.5 text-xs text-white">x{VELOCIDAD_REPETICION}</span>}
          </p>
        ) : (
          <p className="text-sm">Todavía no hay ejecuciones. Genera un plan desde Semana y míralo aquí.</p>
        )}
        <div className="flex flex-wrap items-center gap-2 md:ml-auto">
          {modo.tipo === "vivo" ? (
            foto.recientes.some((x) => x.estado !== "en_curso") && (
              <>
                <label className="sr-only" htmlFor="a-repetir">
                  Ejecución a repetir
                </label>
                <select
                  id="a-repetir"
                  value={aRepetir}
                  onChange={(x) => setARepetir(x.target.value)}
                  className="max-w-56 rounded-lg border-2 border-negro bg-white px-2 py-1 text-sm"
                >
                  {foto.recientes
                    .filter((x) => x.estado !== "en_curso")
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {NOMBRE_TIPO[x.tipo] ?? x.tipo} · {fechaHoraCorta(x.iniciada_en)}
                      </option>
                    ))}
                </select>
                <button type="button" onClick={repetir} className="rounded-full border-2 border-negro px-3 py-1 text-sm font-semibold">
                  Repetir a {VELOCIDAD_REPETICION}x
                </button>
              </>
            )
          ) : (
            <button type="button" onClick={volverEnVivo} className="rounded-full bg-acento px-3 py-1 text-sm font-semibold text-sobre-acento">
              Volver a en vivo
            </button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm font-semibold">
          {error}
        </p>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          {webgl !== false && (
            <div className="h-[360px] overflow-hidden rounded-xl border-2 border-negro md:h-[520px]">
              {webgl && (
                <AgenciaMarketing
                  agentes={foto.agentes}
                  estados={estados}
                  seleccionado={elegido}
                  onElegir={elegir}
                  animada={animada}
                />
              )}
            </div>
          )}
          {webgl === false && (
            <p className="mb-2 text-sm text-gris" data-testid="sin-webgl">
              Este navegador no muestra 3D. Aquí tienes al equipo con su estado.
            </p>
          )}

          <h2 className="mt-4 text-lg">Equipo</h2>
          <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" data-testid="lista-agentes">
            {foto.agentes.map((a) => {
              const x = estados.get(a.clave)!;
              return (
                <li key={a.clave}>
                  <button
                    type="button"
                    onClick={() => elegir(a.clave)}
                    data-testid={`agente-${a.clave}`}
                    data-estado={x.estado}
                    aria-pressed={elegido === a.clave}
                    className="flex w-full items-start gap-2 rounded-lg border-2 border-negro/20 p-2 text-left text-sm aria-pressed:border-negro"
                  >
                    <span
                      aria-hidden
                      className={`mt-1 h-3 w-3 shrink-0 rounded-full ${x.estado === "pensando" || x.estado === "generando" ? "animate-pulse" : ""}`}
                      style={{ background: COLOR_ESTADO[x.estado] }}
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold">{a.nombre}</span>
                      <span className="block text-xs text-gris">{x.etiqueta ?? NOMBRE_ESTADO[x.estado]}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="space-y-4 lg:self-start">
        <aside ref={panel} aria-label="Detalle del agente" data-testid="detalle-agente" className="rounded-xl border-2 border-negro p-3">
          {!elegidoAgente ? (
            <p className="text-sm text-gris">Toca un agente para ver su último paso.</p>
          ) : (
            <div className="text-sm">
              <div className="flex items-center gap-2">
                <h2 className="text-lg">{elegidoAgente.nombre}</h2>
                <span
                  className="rounded-full px-2 py-0.5 text-xs font-semibold text-white"
                  style={{ background: estados.get(elegidoAgente.clave)!.estado === "espera" ? TINTA.secundaria : COLOR_ESTADO[estados.get(elegidoAgente.clave)!.estado] }}
                >
                  {estados.get(elegidoAgente.clave)!.etiqueta ?? NOMBRE_ESTADO[estados.get(elegidoAgente.clave)!.estado]}
                </span>
                <button type="button" onClick={() => setElegido(null)} className="ml-auto text-xs underline">
                  Cerrar
                </button>
              </div>
              {!pasoElegido || !detalle || detalle.id !== pasoElegido ? (
                <p className="mt-2 text-gris">
                  {pasoElegido ? "Cargando…" : `Todavía no trabaja en esta ejecución. Usa ${elegidoAgente.modelo}.`}
                </p>
              ) : (
                <>
                  <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                    <dt className="text-gris">Modelo</dt>
                    <dd className="break-all">
                      {detalle.modelo}
                      {detalle.uso_respaldo && <span className="ml-1 rounded bg-negro px-1 text-xs text-white">Respaldo</span>}
                    </dd>
                    <dt className="text-gris">Temperatura</dt>
                    <dd>{detalle.temperatura ?? "—"}</dd>
                    <dt className="text-gris">Tokens</dt>
                    <dd>
                      {detalle.tokens_entrada ?? "—"} de entrada · {detalle.tokens_salida ?? "—"} de salida
                    </dd>
                    <dt className="text-gris">Costo</dt>
                    <dd>{usd(detalle.costo_usd, 5)}</dd>
                    <dt className="text-gris">Duración</dt>
                    <dd>{duracion(detalle.duracion_ms)}</dd>
                  </dl>
                  {detalle.error && (
                    <p role="note" className="mt-2 rounded-lg border-2 p-2 font-semibold" style={{ borderColor: COLOR_ESTADO.error }}>
                      Error: {detalle.error}
                    </p>
                  )}
                  {detalle.resumen && <p className="mt-2">{detalle.resumen}</p>}
                  {detalle.entrada && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs underline">Entrada</summary>
                      <pre className="mt-1 max-h-60 overflow-auto rounded bg-menta-claro/50 p-2 text-xs whitespace-pre-wrap">{detalle.entrada}</pre>
                    </details>
                  )}
                  {detalle.salida && (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs underline">Salida completa</summary>
                      <pre className="mt-1 max-h-60 overflow-auto rounded bg-menta-claro/50 p-2 text-xs whitespace-pre-wrap">{detalle.salida}</pre>
                    </details>
                  )}
                </>
              )}
            </div>
          )}
        </aside>
        {foto.medios.length > 0 && <MediosEnCurso marca={marca} medios={foto.medios} ahora={ahora} />}
        </div>
      </div>
    </div>
  );
}
