// HU-31: la muestra de una voz del catálogo. La pide el panel (Ajustes › Voces) con CLAVE, después
// de dejar en `voces.muestra_firma` el resumen de la voz actual. Dice la frase fija de la marca, se
// guarda en muestras/voces/<clave>-<firma>.<ext> (caché: no se vuelve a generar mientras la voz no
// cambie) y cuenta en el gasto de voz del mes, como una pista sin pieza (D136).

import { almacenDesdeEntorno } from './almacen.js';
import { cargarVoces, generarPista } from './audio/index.js';
import { FRASE_MUESTRA } from './audio/tipos.js';
import { ErrorMedios, elegirProveedores, opcionesMediosDesdeEntorno } from './medios/index.js';
import type { Dependencias } from './tipos.js';

export type ResultadoMuestra = { estado: 'ok'; archivo: string } | { estado: 'error'; motivo: string };

const CLAVE = /^[a-z_]{2,30}$/;

export const rutaMuestra = (clave: string, firma: string, extension: string) => `muestras/voces/${clave}-${firma.slice(0, 16)}.${extension}`;

export async function muestraDeVoz(deps: Dependencias): Promise<ResultadoMuestra> {
  const clave = deps.variables.CLAVE ?? '';
  try {
    if (!CLAVE.test(clave)) throw new Error('Falta CLAVE o no es válida.');
    const { rows } = await deps.db.query(`select muestra_firma from voces where clave = $1 and activa`, [clave]);
    const firma: string | null = rows[0]?.muestra_firma ?? null;
    if (!rows[0]) throw new Error(`No existe la voz ${clave} o está apagada.`);
    if (!firma || !/^[0-9a-f]{16,}$/.test(firma)) throw new Error('El panel no pidió la muestra de esta voz.');
    const voz = (await cargarVoces(deps.db)).get(clave);
    if (!voz) throw new Error(`El proveedor de la voz ${clave} está apagado.`);

    const opciones = deps.medios ?? opcionesMediosDesdeEntorno();
    const eleccion = await elegirProveedores(deps, 'voz', opciones);
    if (!eleccion.habilitado) throw new Error('La voz está apagada en Ajustes › Medios: enciéndela para escuchar muestras.');
    const almacen = deps.almacen ?? almacenDesdeEntorno(deps.marca);
    const pista = await generarPista(
      deps, almacen, eleccion, null, { tipo: 'voz', pedido: { texto: FRASE_MUESTRA, voz }, preferido: voz.proveedor }, opciones,
      (_id, ext) => rutaMuestra(clave, firma, ext),
    );
    // Si la voz cambió mientras tanto, la muestra ya no es la vigente: no se marca.
    await deps.db.query(
      `update voces set muestra_archivo = $2, muestra_estado = 'ok', muestra_error = null where clave = $1 and muestra_firma = $3`,
      [clave, pista.archivo, firma],
    );
    deps.log.info(`muestra_voz ${clave}: ${pista.archivo}`);
    return { estado: 'ok', archivo: pista.archivo };
  } catch (e) {
    const motivo = e instanceof ErrorMedios && e.codigo === 'LIMITE' ? `${e.message}. Sube el límite de voz en Ajustes › Medios.` : (e as Error).message;
    deps.log.error(`muestra_voz ${clave}: ${motivo}`);
    if (CLAVE.test(clave)) {
      await deps.db.query(`update voces set muestra_estado = 'error', muestra_error = $2 where clave = $1`, [clave, motivo.slice(0, 300)]);
    }
    return { estado: 'error', motivo };
  }
}
