// Solo en Node: comprueba la configuración de acceso y detiene el proceso si no es segura.
import { comprobarArranque } from "./lib/auth";

try {
  comprobarArranque();
} catch (e) {
  console.error(`El panel no arranca: ${(e as Error).message}`);
  process.exit(1);
}
