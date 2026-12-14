// Se ejecuta una vez al arrancar el servidor. Si la configuración de acceso no es segura
// (por ejemplo AUTH_MODO=local dentro de Cloud Run), el panel se niega a arrancar.

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("./instrumentation-node");
}
