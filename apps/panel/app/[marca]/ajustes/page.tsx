import { EnConstruccion } from "@/components/en-construccion";

// Ajustes queda fuera del grupo (activa): se abre aunque la marca esté apagada.
export default function Ajustes() {
  return (
    <EnConstruccion
      titulo="Ajustes"
      bloque="C2c"
      detalle="Ahí estarán la ficha de la marca, los 10 agentes con su modelo y el botón para encender o apagar la marca."
    />
  );
}
