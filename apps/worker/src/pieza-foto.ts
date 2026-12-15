// HU-21: una pieza con una foto del dueño tal cual. La lanza el panel (Biblioteca) con
// REFERENCIA_ID, PROGRAMADA_PARA y, si el dueño la eligió, RED. No llama al generador de
// imágenes: solo recorta la foto, centrada, al formato de la red. El Estratega elige la red si
// quedó a criterio de la agencia y el Copywriter escribe el texto. La pieza queda en borrador,
// con etiqueta_ia = false y sin filas en medios_generados.

import { randomUUID } from 'node:crypto';
import { COLOR } from '@agencia/estilo';
import sharp from 'sharp';
import { z } from 'zod';
import { almacenDesdeEntorno } from './almacen.js';
import { avisar } from './avisos.js';
import { cargarAgentes, cargarValores, fechaLima } from './config.js';
import { llamarAgente } from './especialista.js';
import { extraerJson } from './json.js';
import { corregirEstilo, textoFinal } from './plan-semanal.js';
import { esquemaCopy, fallosDeEstilo, type Pieza } from './piezas.js';
import type { Dependencias } from './tipos.js';

/** Redes que publican una imagen, con el formato de la pieza y su tamaño (CLAUDE.md, «Redes»). */
export const FORMATO_FOTO: Record<string, { formato: string; ancho: number; alto: number }> = {
  instagram: { formato: 'imagen', ancho: 1080, alto: 1350 },
  facebook: { formato: 'imagen', ancho: 1080, alto: 1350 },
  linkedin: { formato: 'post', ancho: 1200, alto: 1200 },
  google_business: { formato: 'post', ancho: 1080, alto: 1080 },
  whatsapp: { formato: 'estado', ancho: 1080, alto: 1920 },
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ResultadoPiezaFoto = { estado: 'ok'; ejecucionId: string; piezaId: string } | { estado: 'error'; motivo: string; ejecucionId?: string };

class ErrorFoto extends Error {}

/** Recorta la foto al tamaño de la red, centrada, sin deformarla. JPEG sin metadatos. */
export async function recortarFoto(foto: Buffer, ancho: number, alto: number): Promise<Buffer> {
  return sharp(foto).rotate().resize(ancho, alto, { fit: 'cover', position: 'centre' }).flatten({ background: COLOR.blanco }).jpeg({ quality: 90 }).toBuffer();
}

export async function piezaConFoto(deps: Dependencias): Promise<ResultadoPiezaFoto> {
  const { db, variables } = deps;
  const { rows: ej } = await db.query(`insert into ejecuciones (tipo, estado) values ('pieza_foto', 'en_curso') returning id`);
  const ejecucionId: string = ej[0].id;
  let nombreMarca: string = deps.marca;
  try {
    const refId = variables.REFERENCIA_ID ?? '';
    if (!UUID.test(refId)) throw new ErrorFoto('Falta REFERENCIA_ID o no es válido.');
    const programada = new Date(variables.PROGRAMADA_PARA ?? '');
    if (Number.isNaN(programada.getTime())) throw new ErrorFoto('Falta PROGRAMADA_PARA o no es una fecha válida.');
    if (programada.getTime() <= deps.ahora().getTime()) throw new ErrorFoto('La fecha de la pieza ya pasó.');

    const { rows: refs } = await db.query(
      `select id, nombre, nota, archivo from referencias_marca where id = $1 and activa`,
      [refId],
    );
    const ref = refs[0];
    if (!ref) throw new ErrorFoto('La foto no existe o está archivada.');

    const { rows: cuentas } = await db.query(
      `select distinct on (red) red, id from cuentas_sociales where activa and red = any($1) order by red, id`,
      [Object.keys(FORMATO_FOTO)],
    );
    if (!cuentas.length) throw new ErrorFoto('No hay una cuenta activa que publique imágenes.');
    const cuentaDe = new Map<string, string>(cuentas.map((c) => [c.red, c.id]));

    const { valores, reglas } = await cargarValores(deps);
    nombreMarca = valores.marca;
    const agentes = await cargarAgentes(db, valores);
    const describe = ref.nota?.trim() || ref.nombre;
    const dia = fechaLima(programada);

    // La red: la que eligió el dueño o, si la dejó a criterio de la agencia, la del Estratega.
    let red = variables.RED?.trim() || '';
    if (red && !cuentaDe.has(red)) throw new ErrorFoto(`La red ${red} no tiene una cuenta activa que publique imágenes.`);
    if (!red) {
      const estratega = agentes.get('estratega');
      const disponibles = [...cuentaDe.keys()];
      if (estratega && disponibles.length > 1) {
        const tarea = [
          'El dueño subió una foto real para publicarla tal cual. Elige la red donde funciona mejor.',
          `Lo que muestra la foto: ${describe}. Fecha: ${dia}.`,
          `Redes posibles: ${disponibles.join(', ')}.`,
          'Responde solo JSON: {"red": "...", "motivo": "..."}',
        ].join('\n');
        try {
          const r = z.object({ red: z.string() }).safeParse(extraerJson(await llamarAgente(deps, ejecucionId, estratega, [{ rol: 'user', contenido: tarea }])));
          if (r.success && cuentaDe.has(r.data.red)) red = r.data.red;
        } catch (e) {
          deps.log.error(`pieza_foto: el Estratega no respondió (${(e as Error).message}); se usa la primera red.`);
        }
      }
      if (!red) red = cuentaDe.has('instagram') ? 'instagram' : disponibles[0];
    }
    const { formato, ancho, alto } = FORMATO_FOTO[red];

    // El texto: el Copywriter, con las mismas reglas de estilo que el plan.
    const copywriter = agentes.get('copywriter');
    if (!copywriter) throw new ErrorFoto('No está configurado el Copywriter.');
    const pedido = [
      'Escribe el texto de una publicación con una foto real del dueño, que va tal cual (no es generada).',
      `Red: ${red} (${formato}). Fecha: ${dia}.`,
      `Lo que muestra la foto, según el dueño: ${describe}.`,
      'No inventes nada que no esté en la foto ni en la ficha. Termina con uno de los llamados permitidos.',
      'Responde solo JSON: {"texto": "...", "hashtags": ["#..."]}',
    ].join('\n');
    const copy = esquemaCopy.safeParse(extraerJson(await llamarAgente(deps, ejecucionId, copywriter, [{ rol: 'user', contenido: pedido }])));
    if (!copy.success) throw new ErrorFoto('El Copywriter no entregó un texto válido.');
    const borrador = { red: red as Pieza['red'], texto: copy.data.texto, hashtags: copy.data.hashtags };
    const corregido = await corregirEstilo(deps, ejecucionId, copywriter, borrador, reglas);
    const final = corregido ?? borrador;
    const fallos = corregido ? [] : fallosDeEstilo(borrador, reglas);

    // La foto, recortada al formato de la red. No pasa por el generador (CA2).
    const almacen = deps.almacen ?? almacenDesdeEntorno(deps.marca);
    const piezaId = randomUUID();
    const [a, m] = dia.split('-');
    const archivo = `piezas/${a}/${m}/${piezaId}.jpg`;
    await almacen.subir(archivo, await recortarFoto(await almacen.leer(ref.archivo), ancho, alto), 'image/jpeg');

    await db.query(
      `insert into piezas (id, ejecucion_id, cuenta_social_id, formato, idea, texto, estado, programada_para,
                           modo_fuente, foto_base, referencias, archivo, etiqueta_ia, alerta)
       values ($1, $2, $3, $4, $5, $6, 'borrador', $7, 'foto_tal_cual', $8, $9, $10, false, $11)`,
      [
        piezaId, ejecucionId, cuentaDe.get(red), formato, `Foto tal cual: ${describe}`.slice(0, 300), textoFinal(final),
        programada, ref.id, [ref.id], archivo, fallos.length ? `Revisa el texto: ${fallos.join(' ')}`.slice(0, 300) : null,
      ],
    );
    await db.query(`update ejecuciones set estado = 'ok', terminada_en = now() where id = $1`, [ejecucionId]);
    await avisar(db, 'pieza_lista', `${nombreMarca}: tu pieza con la foto «${describe.slice(0, 60)}» está lista para revisar`, `/pieza/${piezaId}`);
    deps.log.info(`pieza_foto ${ejecucionId}: pieza ${piezaId} en ${red}.`);
    return { estado: 'ok', ejecucionId, piezaId };
  } catch (e) {
    const motivo = (e as Error).message;
    deps.log.error(`pieza_foto ${ejecucionId}: ${motivo}`);
    await db.query(`update ejecuciones set estado = 'error', terminada_en = now() where id = $1`, [ejecucionId]);
    await avisar(db, 'error', `${nombreMarca}: no se pudo crear la pieza con tu foto. ${motivo}`, `/registro?ejecucion=${ejecucionId}`);
    return { estado: 'error', motivo, ejecucionId };
  }
}
