import Link from "next/link";

const SECCIONES = [
  { ruta: "inicio", nombre: "Inicio" },
  { ruta: "semana", nombre: "Semana" },
  { ruta: "agencia", nombre: "Agencia" },
  { ruta: "biblioteca", nombre: "Biblioteca" },
  { ruta: "publicar", nombre: "Publicar" },
  { ruta: "resultados", nombre: "Resultados" },
  { ruta: "registro", nombre: "Registro" },
  { ruta: "ajustes", nombre: "Ajustes" },
];

export function MenuPrincipal({ marca }: { marca: string }) {
  return (
    <nav aria-label="Secciones" className="flex flex-wrap gap-1">
      {SECCIONES.map((s) => (
        <Link
          key={s.ruta}
          href={`/${marca}/${s.ruta}`}
          className="rounded-full px-3 py-1.5 text-sm font-medium hover:bg-menta-claro"
        >
          {s.nombre}
        </Link>
      ))}
    </nav>
  );
}
