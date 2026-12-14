// Arma las dependencias reales desde las variables de entorno.

import { crearPool } from './db.js';
import { crearClienteOpenCode } from './ia.js';
import { leerMarca } from './tareas.js';
import { registroConsola, type Dependencias } from './tipos.js';

export function dependenciasDesdeEntorno(variables: Record<string, string> = {}): Dependencias {
  const marca = leerMarca(process.env.MARCA);
  return {
    db: crearPool(marca),
    ia: crearClienteOpenCode(),
    marca,
    ahora: () => new Date(),
    log: registroConsola,
    variables,
  };
}
