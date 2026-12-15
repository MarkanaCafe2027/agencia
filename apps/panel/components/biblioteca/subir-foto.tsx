"use client";

// HU-20 (y HU-21): Subir foto. Elegir archivo → vista previa → modo → nota → Guardar, con el aviso
// fijo de las caras y una barra de progreso. El navegador rechaza antes de subir lo que no es
// JPG, PNG, HEIC o WEBP y lo que pasa de 20 MB. En el celular, el selector ofrece cámara o galería.

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { ErrorCliente, llamarApi } from "@/lib/cliente";
import { ACEPTAR, MAX_NOTA, problemaDeArchivo } from "@/lib/subidas-reglas";
import { CamposTalCual, pedidoTalCual, talCualInicial, type ValorTalCual } from "./tal-cual";

type Modo = "foto_subida" | "foto_tal_cual";
type Estado = { paso: "elegir" | "datos" } | { paso: "subiendo"; porcentaje: number } | { paso: "confirmando" };

interface Subida {
  subida_id: string;
  url: string;
}
interface Confirmada {
  id: string;
  aviso: string | null;
  pieza_en_camino: boolean;
}

/** PUT con progreso: fetch todavía no informa el avance de una subida; XMLHttpRequest sí. */
function subirConProgreso(url: string, archivo: File, tipo: string, avance: (p: number) => void): Promise<void> {
  return new Promise((ok, mal) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", tipo);
    xhr.upload.onprogress = (e) => e.lengthComputable && avance(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return ok();
      let mensaje = `La subida falló (${xhr.status}).`;
      try {
        mensaje = JSON.parse(xhr.responseText).error.mensaje ?? mensaje;
      } catch {}
      mal(new ErrorCliente("SUBIDA", mensaje));
    };
    xhr.onerror = () => mal(new ErrorCliente("SUBIDA", "Se cortó la conexión durante la subida. Vuelve a intentarlo."));
    xhr.send(archivo);
  });
}

export function SubirFoto({ marca, redes }: { marca: string; redes: string[] }) {
  const router = useRouter();
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [sinVista, setSinVista] = useState(false);
  const [modo, setModo] = useState<Modo>("foto_subida");
  const [nota, setNota] = useState("");
  const [talCual, setTalCual] = useState<ValorTalCual>(() => talCualInicial());
  const [estado, setEstado] = useState<Estado>({ paso: "elegir" });
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);

  useEffect(() => () => void (vista && URL.revokeObjectURL(vista)), [vista]);

  function reiniciar() {
    setArchivo(null);
    setVista(null);
    setSinVista(false);
    setModo("foto_subida");
    setNota("");
    setTalCual(talCualInicial());
    setEstado({ paso: "elegir" });
    setError(null);
    if (entrada.current) entrada.current.value = "";
  }

  function elegir(f: File | undefined) {
    setListo(null);
    if (!f) return;
    const problema = problemaDeArchivo(f.name, f.type, f.size);
    if (problema) {
      reiniciar();
      setError(problema);
      return;
    }
    setError(null);
    setArchivo(f);
    setSinVista(false);
    setVista(URL.createObjectURL(f));
    setEstado({ paso: "datos" });
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!archivo) return;
    setError(null);
    try {
      const tipo = archivo.type || (/\.hei[cf]$/i.test(archivo.name) ? "image/heic" : "");
      const s = await llamarApi<Subida>(`/api/${marca}/biblioteca/subidas`, "POST", { nombre: archivo.name, tipo, tamano: archivo.size });
      setEstado({ paso: "subiendo", porcentaje: 0 });
      await subirConProgreso(s.url, archivo, tipo, (porcentaje) => setEstado({ paso: "subiendo", porcentaje }));
      setEstado({ paso: "confirmando" });
      const nombre = archivo.name.replace(/\.[^.]+$/, "");
      const c = await llamarApi<Confirmada>(`/api/${marca}/biblioteca/subidas/${s.subida_id}/confirmar`, "POST", {
        modo,
        nota,
        nombre,
        ...(modo === "foto_tal_cual" ? pedidoTalCual(talCual) : {}),
      });
      const partes = [
        c.pieza_en_camino
          ? "Foto guardada. La agencia está armando la pieza: te aviso en la campana cuando esté en Semana."
          : "Foto guardada en Mis fotos. La agencia la tendrá en cuenta en el próximo plan.",
      ];
      if (c.aviso) partes.push(c.aviso);
      reiniciar();
      setAbierto(false);
      setListo(partes.join(" "));
      router.push(`/${marca}/biblioteca?origen=subida&ver=${c.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Algo falló al subir la foto.");
      setEstado({ paso: "datos" });
    }
  }

  const ocupado = estado.paso === "subiendo" || estado.paso === "confirmando";

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => {
            setAbierto((a) => !a);
            setListo(null);
          }}
          aria-expanded={abierto}
          aria-controls={`${id}-panel`}
          className="rounded-full bg-acento px-4 py-2 font-semibold text-sobre-acento"
        >
          Subir foto
        </button>
        {listo && (
          <p role="status" className="text-sm font-semibold" data-testid="subida-lista">
            {listo}
          </p>
        )}
      </div>

      {abierto && (
        <form
          id={`${id}-panel`}
          onSubmit={guardar}
          aria-label="Subir foto"
          className="mt-3 grid gap-4 rounded-2xl border-2 border-negro bg-white p-4"
          data-testid="subir-foto"
        >
          <p className="rounded-xl bg-menta-claro px-3 py-2 text-sm font-semibold">No subas fotos con caras reconocibles.</p>

          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer rounded-full border-2 border-negro px-4 py-2 text-sm font-semibold focus-within:outline focus-within:outline-2">
              {archivo ? "Elegir otra foto" : "Elegir foto"}
              <input
                ref={entrada}
                type="file"
                accept={ACEPTAR}
                className="sr-only"
                disabled={ocupado}
                onChange={(e) => elegir(e.target.files?.[0])}
                data-testid="archivo-foto"
              />
            </label>
            {archivo && (
              <span className="text-sm text-gris">
                {archivo.name} · {(archivo.size / 1024 / 1024).toFixed(1)} MB
              </span>
            )}
          </div>

          {archivo && vista && (
            <>
              <div className="flex justify-center rounded-xl bg-menta-claro p-2">
                {sinVista ? (
                  <p className="p-6 text-center text-sm">Este navegador no muestra fotos HEIC. Al guardarla, la paso a JPG.</p>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={vista} alt="Vista previa de la foto" onError={() => setSinVista(true)} className="max-h-72 rounded-lg object-contain" />
                )}
              </div>

              <fieldset className="grid gap-2">
                <legend className="text-sm font-semibold">¿Qué hace la agencia con ella?</legend>
                <label className="flex items-start gap-2 text-sm">
                  <input type="radio" name="modo" value="foto_subida" checked={modo === "foto_subida"} onChange={() => setModo("foto_subida")} className="mt-1" />
                  <span>
                    <strong>Generar a partir de la foto.</strong> La usa de referencia para crear piezas nuevas.
                  </span>
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="radio"
                    name="modo"
                    value="foto_tal_cual"
                    checked={modo === "foto_tal_cual"}
                    disabled={!redes.length}
                    onChange={() => setModo("foto_tal_cual")}
                    className="mt-1"
                  />
                  <span>
                    <strong>Usar tal cual.</strong> Se publica sin cambios, con el texto que escriba el Copywriter.
                    {!redes.length && <span className="block text-gris">Necesitas una cuenta activa en Ajustes.</span>}
                  </span>
                </label>
              </fieldset>

              {modo === "foto_tal_cual" && <CamposTalCual valor={talCual} cambiar={setTalCual} redes={redes} />}

              <label className="text-sm font-semibold">
                Nota (opcional)
                <textarea
                  value={nota}
                  maxLength={MAX_NOTA}
                  rows={2}
                  onChange={(e) => setNota(e.target.value)}
                  placeholder="nuevo vaso de temporada"
                  className="mt-1 block w-full rounded-lg border-2 border-negro bg-white px-2 py-1.5 text-sm font-normal"
                />
                <span className="block text-right text-xs font-normal text-gris">
                  {nota.length}/{MAX_NOTA}
                </span>
              </label>
            </>
          )}

          {estado.paso === "subiendo" && (
            <div>
              <p className="text-sm">Subiendo… {estado.porcentaje}%</p>
              <div
                role="progressbar"
                aria-label="Avance de la subida"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={estado.porcentaje}
                className="mt-1 h-3 overflow-hidden rounded-full border-2 border-negro bg-menta-claro"
              >
                <div className="h-full bg-negro" style={{ width: `${estado.porcentaje}%` }} />
              </div>
            </div>
          )}
          {estado.paso === "confirmando" && <p className="text-sm">Guardando y pasando a JPG…</p>}

          {error && (
            <p role="alert" className="text-sm font-semibold" data-testid="error-subida">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={!archivo || ocupado}
              className="rounded-full bg-negro px-5 py-2 font-semibold text-white disabled:opacity-50"
            >
              Guardar
            </button>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => {
                reiniciar();
                setAbierto(false);
              }}
              className="px-2 py-2 text-sm underline"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
