// Chequeo de vida para Docker y Cloud Run. No toca la base ni pide acceso.
export function GET() {
  return Response.json({ ok: true });
}
