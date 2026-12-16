"use client";

// HU-23: ver y escuchar los medios en el detalle de la pieza. Imagen a tamaño real o carrusel;
// para video, reproductor con controles, subtítulos activables y botón de silencio. Debajo, el
// guion con la voz de cada línea, la música y la duración, y el interruptor Etiqueta de IA. En
// borrador: Otra voz, Otra música y Volver a montar (E3b, D135), y Grabar mi voz (D172).

import { SENAL_ESTADO } from "@agencia/estilo";
import { useCallback, useEffect, useRef, useState } from "react";
import { llamarApi } from "@/lib/cliente";
import type { MediosPieza, Parte } from "@/lib/medios-pieza";
import { GrabarMiVoz } from "./grabar-voz";

const NOMBRE_VOZ: Record<string, string> = { narradora: "Narradora", barista: "Barista", cliente: "Cliente" };
const BOTONES: { parte: Parte; texto: string; accion: keyof MediosPieza["acciones"] }[] = [
  { parte: "voz", texto: "Otra voz", accion: "otra_voz" },
  { parte: "musica", texto: "Otra música", accion: "otra_musica" },
  { parte: "montaje", texto: "Volver a montar", accion: "volver_a_montar" },
];
const ESPERA_MS = 4000;
const ESPERA_MAX_MS = 5 * 60_000;
const boton = "rounded-full border-2 border-negro px-3 py-1.5 text-sm font-semibold disabled:opacity-50";

const segundos = (s: number) => `${s.toLocaleString("es-PE", { maximumFractionDigits: 1 })} s`;

function Carrusel({ imagenes, marco }: { imagenes: { url: string }[]; marco: React.CSSProperties }) {
  const [i, setI] = useState(0);
  const lista = useRef<HTMLUListElement>(null);
  const ir = (n: number) => {
    const destino = Math.max(0, Math.min(imagenes.length - 1, n));
    setI(destino);
    const el = lista.current?.children[destino] as HTMLElement | undefined;
    el?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
  };
  return (
    <div data-testid="carrusel">
      <ul
        ref={lista}
        className="flex snap-x snap-mandatory overflow-x-auto rounded-lg"
        onScroll={(e) => {
          const el = e.currentTarget;
          setI(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
        }}
      >
        {imagenes.map((img, n) => (
          <li key={img.url} className="w-full shrink-0 snap-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img.url} alt={`Imagen ${n + 1} de ${imagenes.length}`} className="w-full rounded-lg bg-menta-claro object-contain" style={marco} />
          </li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-center gap-3 text-sm">
        <button type="button" className={boton} onClick={() => ir(i - 1)} disabled={i === 0}>
          Anterior
        </button>
        <span aria-live="polite">
          {i + 1} de {imagenes.length}
        </span>
        <button type="button" className={boton} onClick={() => ir(i + 1)} disabled={i === imagenes.length - 1}>
          Siguiente
        </button>
      </div>
    </div>
  );
}

function Reproductor({ video }: { video: NonNullable<MediosPieza["video"]> }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [silencio, setSilencio] = useState(false);
  const [subtitulos, setSubtitulos] = useState(true);

  useEffect(() => {
    const pista = ref.current?.textTracks[0];
    if (pista) pista.mode = subtitulos ? "showing" : "hidden";
  }, [subtitulos, video.url]);

  return (
    <div>
      <video
        ref={ref}
        key={video.url}
        data-testid="reproductor"
        src={video.url}
        controls
        playsInline
        preload="metadata"
        muted={silencio}
        className="mx-auto max-h-[70vh] w-full rounded-lg bg-negro object-contain"
      >
        {video.subtitulos && <track kind="subtitles" src={video.subtitulos} srcLang="es" label="Español" default />}
      </video>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={boton} aria-pressed={silencio} onClick={() => setSilencio((s) => !s)}>
          {silencio ? "Activar sonido" : "Silenciar"}
        </button>
        {video.subtitulos && (
          <button type="button" className={boton} aria-pressed={subtitulos} onClick={() => setSubtitulos((s) => !s)}>
            {subtitulos ? "Ocultar subtítulos" : "Mostrar subtítulos"}
          </button>
        )}
      </div>
      <p className="mt-2 text-sm text-gris" data-testid="datos-montaje">
        {video.duracion_s !== null && <>Duración: {segundos(video.duracion_s)}</>}
        {video.lufs !== null && <> · Volumen: {video.lufs.toLocaleString("es-PE", { maximumFractionDigits: 1 })} LUFS</>}
      </p>
      {video.alerta && (
        <p role="note" className="mt-2 rounded-lg border-2 p-2 text-sm" style={{ borderColor: SENAL_ESTADO.ambar }}>
          <span className="font-semibold">Revisa el video:</span> {video.alerta}
        </p>
      )}
    </div>
  );
}

/** HU-07: la vista previa va en el marco de la red (9:16 para reels e historias; 4:5 para publicaciones). */
export function MediosDePieza({ marca, piezaId, aspecto = null }: { marca: string; piezaId: string; aspecto?: string | null }) {
  const [m, setM] = useState<MediosPieza | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [esperando, setEsperando] = useState<{ desde: number; creado: string | null } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const datos = await llamarApi<MediosPieza>(`/api/${marca}/piezas/${piezaId}/medios`, "GET");
      setM(datos);
      setError(null);
      return datos;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }, [marca, piezaId]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Las URLs vencen a los 15 minutos: se piden otras un minuto antes.
  useEffect(() => {
    if (!m) return;
    const falta = new Date(m.expira_en).getTime() - Date.now() - 60_000;
    const t = setTimeout(() => void cargar(), Math.max(10_000, falta));
    return () => clearTimeout(t);
  }, [m, cargar]);

  // Después de pedir otra versión, se pregunta cada pocos segundos hasta que llega el video nuevo.
  useEffect(() => {
    if (!esperando) return;
    const t = setInterval(async () => {
      const datos = await cargar();
      const nuevo = datos?.video && datos.video.creado_en !== esperando.creado && new Date(datos.video.creado_en).getTime() >= esperando.desde - 5000;
      if (nuevo) {
        setEsperando(null);
        setAviso({ tipo: "ok", texto: "El video nuevo está listo." });
      } else if (datos?.error_montaje && !datos.montaje_en_curso && Date.now() - esperando.desde > ESPERA_MS * 2) {
        setEsperando(null);
        setAviso({ tipo: "error", texto: `No se pudo montar: ${datos.error_montaje}` });
      } else if (Date.now() - esperando.desde > ESPERA_MAX_MS) {
        setEsperando(null);
        setAviso({ tipo: "error", texto: "Está tardando. Te avisamos en la campana cuando esté listo." });
      }
    }, ESPERA_MS);
    return () => clearInterval(t);
  }, [esperando, cargar]);

  async function rehacer(parte: Parte) {
    setOcupado(true);
    setAviso(null);
    try {
      await llamarApi(`/api/${marca}/piezas/${piezaId}/montaje`, "POST", { parte });
      setEsperando({ desde: Date.now(), creado: m?.video?.creado_en ?? null });
      setAviso({ tipo: "ok", texto: "Rehaciendo el video. Tarda unos minutos; te avisamos en la campana." });
    } catch (e) {
      setAviso({ tipo: "error", texto: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  async function cambiarEtiqueta() {
    if (!m) return;
    setOcupado(true);
    setAviso(null);
    try {
      const r = await llamarApi<{ etiqueta_ia: boolean }>(`/api/${marca}/piezas/${piezaId}/etiqueta`, "POST", { activa: !m.etiqueta_ia });
      setM({ ...m, etiqueta_ia: r.etiqueta_ia });
    } catch (e) {
      setAviso({ tipo: "error", texto: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  if (error) return <p role="alert" className="mt-4 text-sm">No pude cargar los medios: {error}</p>;
  if (!m) return <p className="mt-4 text-sm text-gris">Cargando los medios…</p>;

  const enCurso = m.montaje_en_curso || !!esperando;
  const marco: React.CSSProperties = aspecto ? { aspectRatio: aspecto.replace(":", " / "), maxHeight: "70vh" } : {};
  const hayBotones = BOTONES.some((b) => m.acciones[b.accion]) || enCurso;

  return (
    <section className="mt-4" data-testid="medios-pieza" data-aspecto={aspecto ?? undefined} aria-label="Medios">
      <h3 className="text-sm">Medios</h3>
      <div className="mt-2">
        {m.tipo === "video" && m.video && <Reproductor video={m.video} />}
        {m.tipo === "carrusel" && <Carrusel imagenes={m.imagenes} marco={marco} />}
        {m.tipo === "imagen" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={m.imagenes[0].url}
            alt="Imagen de la pieza"
            data-testid="imagen-pieza"
            className="w-full rounded-lg bg-menta-claro object-contain"
            style={marco}
          />
        )}
        {!m.tipo && <p className="text-sm text-gris">Esta pieza todavía no tiene imagen ni video.</p>}
      </div>

      {m.error_montaje && !enCurso && (
        <p role="note" className="mt-2 rounded-lg border-2 p-2 text-sm" style={{ borderColor: SENAL_ESTADO.rojo }}>
          <span className="font-semibold">El último montaje falló:</span> {m.error_montaje}
        </p>
      )}

      {hayBotones && (
        <div className="mt-3 flex flex-wrap items-center gap-2" data-testid="rehacer">
          {BOTONES.filter((b) => m.acciones[b.accion] || enCurso).map((b) => (
            <button key={b.parte} type="button" className={boton} disabled={ocupado || enCurso || !m.acciones[b.accion]} onClick={() => rehacer(b.parte)}>
              {b.texto}
            </button>
          ))}
          {enCurso && <span className="text-sm font-semibold" aria-live="polite">Montando el video…</span>}
        </div>
      )}
      {aviso && (
        <p role={aviso.tipo === "error" ? "alert" : "status"} className="mt-2 text-sm">
          {aviso.texto}
        </p>
      )}

      {(m.guion.lineas.length > 0 || m.guion.musica) && (
        <div className="mt-4" data-testid="guion-audio">
          <h4 className="text-sm font-semibold">Voces y música</h4>
          {m.guion.lineas.length > 0 && (
            <ol className="mt-1 space-y-1 text-sm">
              {m.guion.lineas.map((l, i) => (
                <li key={i}>
                  <span className="font-semibold" title={l.descripcion ?? undefined}>
                    {NOMBRE_VOZ[l.voz] ?? l.voz}
                  </span>
                  {l.estilo && <span className="text-gris"> ({l.estilo})</span>}: «{l.texto}»
                </li>
              ))}
            </ol>
          )}
          {m.guion.musica && (
            <p className="mt-1 text-sm">
              <span className="font-semibold">Música:</span> {m.guion.musica}
            </p>
          )}
          {m.guion.duracion_s !== null && (
            <p className="mt-1 text-sm">
              <span className="font-semibold">Duración:</span> {segundos(m.guion.duracion_s)}
            </p>
          )}
        </div>
      )}

      {m.grabar_voz?.editable && (
        <GrabarMiVoz
          marca={marca}
          piezaId={piezaId}
          lineas={m.grabar_voz.lineas}
          completas={m.grabar_voz.completas}
          puedeMontar={m.acciones.mi_voz}
          montando={enCurso || ocupado}
          alCambiar={async () => {
            await cargar();
          }}
          montar={() => void rehacer("mi_voz")}
        />
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={m.etiqueta_ia}
          aria-label="Etiqueta de IA"
          disabled={m.etiqueta_bloqueada || ocupado}
          onClick={cambiarEtiqueta}
          className={`flex items-center gap-2 rounded-full border-2 border-negro px-3 py-1 text-sm font-semibold disabled:opacity-60 ${m.etiqueta_ia ? "bg-acento text-sobre-acento" : "bg-white"}`}
        >
          <span aria-hidden className={`inline-block h-3 w-3 rounded-full border-2 border-negro ${m.etiqueta_ia ? "bg-negro" : "bg-white"}`} />
          Etiqueta de IA: {m.etiqueta_ia ? "sí" : "no"}
        </button>
        <span className="text-sm text-gris">
          {m.etiqueta_bloqueada ? "Bloqueada: la imagen o el video se hicieron con IA." : "Es tu foto: tú decides si lleva la etiqueta."}
        </span>
      </div>
    </section>
  );
}
