// Registro de los adaptadores reales (E2b). Todos cumplen GeneradorMedios; el interruptor de
// medios_config elige cuál se usa. Se conectan de verdad en la nube (subpasos 13.7 a 13.9).

import { flux } from './flux.js';
import { higgsfieldVideo } from './higgsfield.js';
import type { EntornoMedios } from './http.js';
import { klingImagen, klingVideo } from './kling.js';
import { klingOficial } from './kling_oficial.js';
import { runway } from './runway.js';
import { ErrorMedios, type DatosProveedor, type GeneradorMedios } from './tipos.js';
import { vertexGeminiImagen, vertexImagen, vertexVeo } from './vertex.js';

const FABRICAS: Record<string, (p: DatosProveedor, e: EntornoMedios) => GeneradorMedios> = {
  vertex_gemini_imagen: vertexGeminiImagen,
  vertex_imagen: vertexImagen,
  vertex_veo: vertexVeo,
  flux,
  kling_imagen: klingImagen,
  kling_video: klingVideo,
  // D173: API oficial de Kling, con la clave del Developer Console.
  kling_4_flash: klingOficial,
  kling_4: klingOficial,
  // D175: Higgsfield, respaldo de Kling con otra empresa.
  higgsfield_seedance: higgsfieldVideo,
  higgsfield_kling3: higgsfieldVideo,
  // D178: los otros modelos de Higgsfield que se eligen en Ajustes.
  higgsfield_wan3: higgsfieldVideo,
  higgsfield_kling3_4k: higgsfieldVideo,
  runway,
};

export const CLAVES_REALES = Object.keys(FABRICAS);

/**
 * El adaptador de una fila de proveedores_medios. Si el modelo sigue con el valor de ejemplo
 * (MODELO_FLUX, ...) no se llama a nadie: el ID real se copia al configurar el proveedor (13.7).
 */
export function crearAdaptador(p: DatosProveedor, entorno: EntornoMedios): GeneradorMedios {
  const fabrica = FABRICAS[p.clave];
  if (!fabrica) throw new ErrorMedios('SIN_ADAPTADOR', `No hay adaptador para ${p.nombre} (${p.clave})`);
  if (!p.modelo || /^MODELO_/.test(p.modelo)) {
    throw new ErrorMedios('SIN_ADAPTADOR', `Falta el ID del modelo de ${p.nombre}: cópialo en proveedores_medios.modelo`);
  }
  return fabrica(p, entorno);
}
