// Solo para local (LANZADOR=local): escucha en el puerto 8081 dentro de Docker (no se publica)
// y recibe POST /lanzar con { "tarea": "plan_semanal", "variables": { ... } }.
// Responde 202 enseguida y corre la tarea igual que un Cloud Run Job.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { ejecutarTarea, ErrorTarea, leerTarea } from './tareas.js';
import type { Dependencias, Tarea } from './tipos.js';

const LIMITE_CUERPO = 64 * 1024;

function responder(res: ServerResponse, estado: number, cuerpo: unknown) {
  res.writeHead(estado, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(cuerpo));
}

function error(res: ServerResponse, estado: number, codigo: string, mensaje: string) {
  responder(res, estado, { error: { codigo, mensaje } });
}

async function leerCuerpo(req: IncomingMessage): Promise<string> {
  let total = 0;
  const partes: Buffer[] = [];
  for await (const parte of req) {
    total += (parte as Buffer).length;
    if (total > LIMITE_CUERPO) throw new ErrorTarea('CUERPO_GRANDE', 'El cuerpo pasa de 64 KB.');
    partes.push(parte as Buffer);
  }
  return Buffer.concat(partes).toString('utf8');
}

/**
 * `crearDeps` arma las dependencias de cada ejecución; `alTerminar` sirve a las pruebas
 * para esperar a que la tarea en segundo plano termine.
 */
export function crearServidor(
  crearDeps: (variables: Record<string, string>) => Dependencias,
  alTerminar: (tarea: Tarea, ok: boolean, e?: Error) => void = () => {},
): Server {
  return createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/salud') return responder(res, 200, { ok: true });
    if (req.url !== '/lanzar') return error(res, 404, 'NO_EXISTE', 'Ruta no encontrada.');
    if (req.method !== 'POST') return error(res, 405, 'METODO', 'Usa POST /lanzar.');

    let tarea: Tarea;
    let variables: Record<string, string> = {};
    try {
      const cuerpo = JSON.parse((await leerCuerpo(req)) || '{}');
      tarea = leerTarea(cuerpo.tarea);
      if (cuerpo.variables !== undefined) {
        const v = cuerpo.variables;
        if (typeof v !== 'object' || v === null || Array.isArray(v) || Object.values(v).some((x) => typeof x !== 'string')) {
          throw new ErrorTarea('VARIABLES_INVALIDAS', 'variables debe ser un objeto de textos.');
        }
        variables = v;
      }
    } catch (e) {
      const codigo = e instanceof ErrorTarea ? e.codigo : 'JSON_INVALIDO';
      return error(res, 400, codigo, (e as Error).message);
    }

    responder(res, 202, { aceptada: true, tarea });
    const deps = crearDeps(variables);
    ejecutarTarea(tarea, deps)
      .then((ok) => alTerminar(tarea, ok))
      .catch((e: Error) => {
        deps.log.error(`${tarea}: ${e.message}`);
        alTerminar(tarea, false, e);
      });
  });
}

// Arranque real (node dist/servidor-local.js).
if (import.meta.url === `file://${process.argv[1]}`) {
  const { dependenciasDesdeEntorno } = await import('./arranque.js');
  const { comprobarModoMedios } = await import('./medios/index.js');
  comprobarModoMedios();
  const base = dependenciasDesdeEntorno();
  const puerto = Number(process.env.PUERTO_LOCAL ?? 8081);
  crearServidor((variables) => ({ ...base, variables })).listen(puerto, () => {
    console.log(`worker-${base.marca} escuchando en el puerto ${puerto} (POST /lanzar).`);
  });
}
