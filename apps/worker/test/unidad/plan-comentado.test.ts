// F3d (HU-14 y HU-15, D144): la respuesta del Director al rehacer el plan y las reglas que propone el Analista.

import { describe, expect, it } from 'vitest';
import { MIN_VECES_PREFERENCIA, normalizarPreferencias } from '../../src/analista.ts';
import { esquemaPieza } from '../../src/piezas.ts';
import { validarPlanRehecho } from '../../src/rehacer.ts';
import { pieza } from '../ayuda.ts';

const P = (n: number, cambios: Record<string, unknown> = {}) => esquemaPieza.parse(pieza(n, cambios));

describe('validarPlanRehecho (HU-14)', () => {
  const originales = [P(0), P(5)];

  it('una pieza por original, en orden; lo que no viene se copia de la original', () => {
    const r = validarPlanRehecho({ piezas: [{ texto: 'Uno. Reserva tu fecha.' }, { combinacion: 'texto_imagen', formato: 'imagen', arte: { prompts: [{ prompt: 'x' }] } }], cambios: ['a'] }, originales);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valor.piezas[0]).toMatchObject({ texto: 'Uno. Reserva tu fecha.', red: originales[0].red, fecha: originales[0].fecha });
    expect(r.valor.piezas[1]).toMatchObject({ combinacion: 'texto_imagen', idea: originales[1].idea });
    expect(r.valor.cambios).toEqual(['a', 'Rehecha con tu comentario del plan.']);
    expect(r.valor.preferencia).toBeNull();
  });

  it('si faltan o sobran piezas, el Director corrige', () => {
    expect(validarPlanRehecho({ piezas: [{}] }, originales)).toMatchObject({ ok: false, error: expect.stringContaining('hay 2 piezas por rehacer y llegaron 1') });
    expect(validarPlanRehecho('nada', originales)).toMatchObject({ ok: false });
    expect(validarPlanRehecho({ piezas: [{}, { combinacion: 'holograma' }] }, originales)).toMatchObject({ ok: false, error: expect.stringContaining('piezas.1.combinacion') });
  });
});

describe('normalizarPreferencias (HU-15)', () => {
  const ids = ['a1', 'a2', 'a3', 'a4'];

  it(`solo grupos de ${MIN_VECES_PREFERENCIA} o más comentarios que existen, con una regla de 5 a 200 caracteres`, () => {
    const texto = JSON.stringify({
      reglas: [
        { regla: '  Usar menos emojis  ', feedback_ids: ['a1', 'a2', 'a3', 'a3', 'zz'] },
        { regla: 'Más videos', feedback_ids: ['a1', 'a2', 'zz', 'yy'] },
        { regla: 'Ok', feedback_ids: ids },
        { regla: 'x'.repeat(201), feedback_ids: ids },
        'basura',
      ],
    });
    expect(normalizarPreferencias(texto, ids)).toEqual([{ regla: 'Usar menos emojis', feedback_ids: ['a1', 'a2', 'a3'] }]);
  });

  it('una respuesta que no es JSON no propone nada', () => {
    expect(normalizarPreferencias('No veo patrones.', ids)).toEqual([]);
    expect(normalizarPreferencias('{"reglas": "ninguna"}', ids)).toEqual([]);
  });
});
