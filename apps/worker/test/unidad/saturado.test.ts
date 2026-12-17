// D168: con «demasiados pedidos» (429) el worker espera antes de reintentar, sin gastar intentos;
// y el motivo de Gemini sin imagen se dice bien. Sin base: una base falsa responde los inserts.

import { describe, expect, it } from 'vitest';
import { almacenEnMemoria } from '../../src/almacen.ts';
import { entornoMedios } from '../../src/medios/http.ts';
import { generarMedio, type Eleccion } from '../../src/medios/index.ts';
import { ErrorMedios, ESPERAS_SATURADO_MS, esSaturado, esTiempoAgotado, type GeneradorMedios } from '../../src/medios/tipos.ts';
import { motivoSinImagen } from '../../src/medios/vertex.ts';
import type { Dependencias } from '../../src/tipos.ts';

function depsFalsas() {
  const estados: string[] = [];
  const db = {
    query: async (sql: string) => {
      if (sql.includes("estado = 'ok'")) estados.push('ok');
      if (sql.includes("estado = 'error'")) estados.push('error');
      return { rows: [{ id: `m${estados.length}`, gasto: 0 }], rowCount: 1 };
    },
  };
  const deps = { db, ahora: () => new Date('2026-12-16T02:00:00Z'), log: { info() {}, error() {} } } as unknown as Pick<
    Dependencias,
    'db' | 'ahora' | 'log'
  >;
  return { deps, estados };
}

const eleccion: Eleccion = {
  habilitado: true,
  limite: 50,
  proveedores: [{ id: 'p1', clave: 'vertex_gemini_imagen', nombre: 'Gemini', modelo: 'gemini-2.5-flash-image', secreto: null, costoUnidad: 0.04 }],
};

/** Falla con los errores dados, en orden, y después devuelve una imagen. */
function generador(errores: Error[]): GeneradorMedios & { llamadas: number } {
  const g = {
    llamadas: 0,
    async generar() {
      const e = errores[g.llamadas++];
      if (e) throw e;
      return { bytes: Buffer.from('jpg'), mime: 'image/jpeg', costoUsd: 0.04 };
    },
  };
  return g;
}

const saturado = () => new ErrorMedios('FALLO', 'Gemini: demasiados pedidos seguidos (429)', 429);

async function generar(errores: Error[]) {
  const { deps, estados } = depsFalsas();
  const g = generador(errores);
  const esperas: number[] = [];
  const opciones = { modo: 'real' as const, generadores: { vertex_gemini_imagen: g }, entorno: entornoMedios({ esperar: async (ms) => void esperas.push(ms) }) };
  const encargo = { piezaId: 'pieza-1', pedido: { prompt: 'cup', tipo: 'imagen' as const, formato: '4:5' as const }, referencias: [] };
  const r = await generarMedio(deps, almacenEnMemoria(), eleccion, encargo, opciones).catch((e) => e as Error);
  return { r, g, esperas, estados };
}

describe('429: esperar antes de reintentar (D168)', () => {
  it('reconoce el 429 por su estado HTTP', () => {
    expect(esSaturado(saturado())).toBe(true);
    expect(esSaturado(new ErrorMedios('FALLO', 'respondió 500', 500))).toBe(false);
    expect(esSaturado(new Error('429'))).toBe(false);
  });

  it('con un 429 espera 30 s y lo vuelve a intentar sin gastar un intento', async () => {
    const { r, g, esperas, estados } = await generar([saturado(), new Error('falla normal')]);
    expect(r).toMatchObject({ mime: 'image/jpeg' });
    expect(g.llamadas).toBe(3);
    expect(esperas).toEqual([30_000]);
    expect(estados).toEqual(['error', 'error', 'ok']);
  });

  it(`espera ${ESPERAS_SATURADO_MS.join(' y ')} ms y, si sigue saturado, se rinde`, async () => {
    const { r, g, esperas } = await generar([saturado(), saturado(), saturado(), saturado()]);
    expect(r).toBeInstanceOf(ErrorMedios);
    expect((r as Error).message).toMatch(/demasiados pedidos/);
    // 2 intentos normales + 2 extra por las esperas.
    expect(g.llamadas).toBe(4);
    expect(esperas).toEqual(ESPERAS_SATURADO_MS);
  });

  it('otro error no espera: 2 intentos, como siempre', async () => {
    const { r, g, esperas } = await generar([new Error('a'), new Error('b')]);
    expect(r).toBeInstanceOf(ErrorMedios);
    expect(g.llamadas).toBe(2);
    expect(esperas).toEqual([]);
  });
});

describe('espera agotada: directo al respaldo (D176)', () => {
  const tiempo = () => new ErrorMedios('TIEMPO', 'Kling 4.0 no terminó a tiempo (900 s); último estado: processing');

  it('reconoce la espera agotada por su código', () => {
    expect(esTiempoAgotado(tiempo())).toBe(true);
    expect(esTiempoAgotado(saturado())).toBe(false);
  });

  it('no reintenta con el mismo proveedor: pasa al respaldo, que sí entrega', async () => {
    const { deps, estados } = depsFalsas();
    const principal = generador([tiempo(), new Error('no debería llegar aquí')]);
    const respaldo = generador([]);
    const dos: Eleccion = {
      habilitado: true,
      limite: 50,
      proveedores: [
        { id: 'p1', clave: 'kling_4', nombre: 'Kling 4.0', modelo: 'kling-4.0', secreto: null, costoUnidad: 0.235 },
        { id: 'p2', clave: 'higgsfield_seedance', nombre: 'Seedance 2.0', modelo: 'seedance', secreto: null, costoUnidad: 0.08 },
      ],
    };
    const opciones = { modo: 'real' as const, generadores: { kling_4: principal, higgsfield_seedance: respaldo }, entorno: entornoMedios({ esperar: async () => {} }) };
    const encargo = { piezaId: 'pieza-1', pedido: { prompt: 'cup', tipo: 'video' as const, formato: '9:16' as const, segundos: 5 }, referencias: [] };
    const r = await generarMedio(deps, almacenEnMemoria(), dos, encargo, opciones);
    expect(r.costoUsd).toBe(0.04);
    expect(principal.llamadas).toBe(1);
    expect(respaldo.llamadas).toBe(1);
    expect(estados).toEqual(['error', 'ok']);
  });

  it('sin respaldo, el error dice el último estado', async () => {
    const { r, g } = await generar([tiempo()]);
    expect(g.llamadas).toBe(1);
    expect((r as Error).message).toMatch(/no terminó a tiempo \(900 s\); último estado: processing/);
  });
});

describe('motivo de Gemini sin imagen (D168)', () => {
  const con = (finishReason?: string, blockReason?: string) => ({ candidates: [{ finishReason }], promptFeedback: blockReason ? { blockReason } : undefined });

  it('NO_IMAGE no es el filtro de seguridad', () => {
    expect(motivoSinImagen(con('NO_IMAGE'))).toBe(' (NO_IMAGE)');
  });

  it('los motivos de seguridad sí lo dicen', () => {
    expect(motivoSinImagen(con('IMAGE_SAFETY'))).toBe(': el filtro de seguridad la bloqueó (IMAGE_SAFETY)');
    expect(motivoSinImagen(con(undefined, 'PROHIBITED_CONTENT'))).toBe(': el filtro de seguridad la bloqueó (PROHIBITED_CONTENT)');
  });

  it('parecerse a una obra existente y sin motivo', () => {
    expect(motivoSinImagen(con('RECITATION'))).toBe(': la bloqueó por parecerse a una obra existente (RECITATION)');
    expect(motivoSinImagen(con('STOP'))).toBe('');
    expect(motivoSinImagen({})).toBe('');
  });
});
