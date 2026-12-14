// HU-32 y HU-26: GET /api/{marca}/eventos, canal en vivo con Server-Sent Events.
// Eventos: hola (al conectar), paso { id, agente, estado, ejecucion_id }, aviso { id, tipo },
// ejecucion { id, tipo, estado } y ping cada 25 s. Con la marca apagada responde 423.
import { rutaDeMarca } from "@/lib/api";
import { flujoEventos } from "@/lib/en-vivo";

export const dynamic = "force-dynamic";

export const GET = rutaDeMarca(async (req, { marca }) => {
  const flujo = await flujoEventos(marca, req.signal);
  return new Response(flujo, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
});
