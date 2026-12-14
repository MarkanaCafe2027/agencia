// Pantalla que llega en un bloque posterior. Deja el menú navegable desde ya.

export function EnConstruccion({ titulo, bloque, detalle }: { titulo: string; bloque: string; detalle?: string }) {
  return (
    <section>
      <h1 className="text-3xl">{titulo}</h1>
      <p className="mt-3 max-w-prose rounded-xl bg-menta-claro p-4">
        Esta pantalla se construye en el bloque {bloque}.{detalle ? ` ${detalle}` : ""}
      </p>
    </section>
  );
}
