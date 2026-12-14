import { EnConstruccion } from "@/components/en-construccion";

export default async function Semana({ searchParams }: PageProps<"/[marca]/semana">) {
  const { estado } = await searchParams;
  const filtro = typeof estado === "string" ? estado : null;
  return (
    <div data-testid="semana" data-filtro={filtro ?? ""}>
      <EnConstruccion
        titulo="Semana"
        bloque="C2b"
        detalle={filtro ? `Filtro aplicado: ${filtro.replace("_", " ")}.` : undefined}
      />
    </div>
  );
}
