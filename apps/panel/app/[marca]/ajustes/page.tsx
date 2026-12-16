// Ajustes queda fuera del grupo (activa): se abre aunque la marca esté apagada (HU-34).
// Público (HU-16), Calendario (HU-17), Temas vetados (HU-19), Preferencias (HU-15), Medios (HU-29), Voces (HU-31),
// Estilo (HU-30) y Agentes y modelos (HU-28). Marca y Redes (HU-34, D150): la ficha se llena con la
// marca apagada y el interruptor «Activar marca» solo muestra los pasos para encenderla.

import { notFound } from "next/navigation";
import { AgentesYModelos } from "@/components/ajustes/agentes";
import { FichaMarca } from "@/components/ajustes/marca";
import { Redes } from "@/components/ajustes/redes";
import { Calendario } from "@/components/ajustes/calendario";
import { Publico } from "@/components/ajustes/publico";
import { Preferencias } from "@/components/ajustes/preferencias";
import { TemasVetados } from "@/components/ajustes/temas-vetados";
import { EstiloMarca } from "@/components/ajustes/estilo";
import { Medios } from "@/components/ajustes/medios";
import { Voces } from "@/components/ajustes/voces";
import { listarAgentes } from "@/lib/agentes";
import { listarDistritos, listarFechas, listarTemas } from "@/lib/contexto";
import { fechaLima } from "@/lib/hora";
import { db } from "@/lib/db";
import { leerEstilo } from "@/lib/estilo";
import { leerFicha, listarRedes } from "@/lib/ficha";
import { esMarca } from "@/lib/marcas";
import { listarMedios } from "@/lib/medios";
import { listarPreferencias } from "@/lib/preferencias";
import { listarVoces } from "@/lib/voces";

const SECCIONES = [
  { id: "marca", nombre: "Marca" },
  { id: "publico", nombre: "Público" },
  { id: "calendario", nombre: "Calendario" },
  { id: "temas", nombre: "Temas vetados" },
  { id: "preferencias", nombre: "Preferencias" },
  { id: "medios", nombre: "Medios" },
  { id: "voces", nombre: "Voces" },
  { id: "estilo", nombre: "Estilo" },
  { id: "agentes", nombre: "Agentes y modelos" },
  { id: "redes", nombre: "Redes" },
];

export default async function Ajustes({ params }: PageProps<"/[marca]/ajustes">) {
  const { marca } = await params;
  if (!esMarca(marca)) notFound();
  const pool = db(marca);
  const mes = fechaLima(new Date()).slice(0, 7);
  const [anio, numMes] = mes.split("-").map(Number);
  const finMes = `${mes}-${String(new Date(Date.UTC(anio, numMes, 0)).getUTCDate()).padStart(2, "0")}`;
  const [{ agentes, modelos }, medios, estilo, voces, distritos, fechas, temas, preferencias, ficha, redes] = await Promise.all([
    listarAgentes(pool), listarMedios(pool), leerEstilo(pool), listarVoces(pool, marca),
    listarDistritos(pool), listarFechas(pool, `${mes}-01`, finMes), listarTemas(pool), listarPreferencias(pool),
    leerFicha(pool, marca), listarRedes(pool),
  ]);

  return (
    <div data-testid="ajustes">
      <h1 className="text-3xl">Ajustes</h1>
      <nav aria-label="Secciones de Ajustes" className="mt-4 flex flex-wrap gap-2">
        {SECCIONES.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="rounded-full border-2 border-negro px-3 py-1 text-sm">
            {s.nombre}
          </a>
        ))}
      </nav>
      <div id="marca" className="mt-8 scroll-mt-4">
        <FichaMarca marca={marca} inicial={ficha} />
      </div>
      <div id="publico" className="mt-10 scroll-mt-4">
        <Publico marca={marca} inicial={distritos} />
      </div>
      <div id="calendario" className="mt-10 scroll-mt-4">
        <Calendario marca={marca} mesInicial={mes} inicial={fechas} distritos={distritos} />
      </div>
      <div id="temas" className="mt-10 scroll-mt-4">
        <TemasVetados marca={marca} inicial={temas} />
      </div>
      <div id="preferencias" className="mt-10 scroll-mt-4">
        <Preferencias marca={marca} inicial={preferencias} />
      </div>
      <div id="medios" className="mt-10 scroll-mt-4">
        <Medios marca={marca} medios={medios} />
      </div>
      <div id="voces" className="mt-10 scroll-mt-4">
        <Voces marca={marca} voces={voces.voces} proveedores={voces.proveedores} guardadas={voces.guardadas} vocesPropias={voces.voces_propias} />
      </div>
      <div id="estilo" className="mt-10 scroll-mt-4">
        <EstiloMarca marca={marca} inicial={estilo} />
      </div>
      <div id="agentes" className="mt-10 scroll-mt-4">
        <AgentesYModelos marca={marca} agentes={agentes} modelos={modelos} />
      </div>
      <div id="redes" className="mt-10 scroll-mt-4">
        <Redes redes={redes} />
      </div>
    </div>
  );
}
