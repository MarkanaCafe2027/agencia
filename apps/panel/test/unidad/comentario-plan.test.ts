// D167: el comentario del dueño al generar el plan.

import { describe, expect, it } from 'vitest';
import { leerComentarioPlan, MAX_COMENTARIO_PLAN } from '../../lib/comentario-plan';

describe('leerComentarioPlan', () => {
  it('sin comentario, vacío o solo espacios es null', () => {
    for (const v of [undefined, null, '', '   ', '\n\t ']) expect(leerComentarioPlan(v)).toEqual({ ok: true, valor: null });
  });

  it('quita los espacios de los extremos y conserva los saltos de línea', () => {
    expect(leerComentarioPlan('  Más baby showers.\r\nY un post para empresas.  ')).toEqual({
      ok: true,
      valor: 'Más baby showers.\nY un post para empresas.',
    });
  });

  it(`acepta hasta ${MAX_COMENTARIO_PLAN} caracteres (contando emojis como uno) y rechaza uno más`, () => {
    expect(leerComentarioPlan('a'.repeat(MAX_COMENTARIO_PLAN))).toMatchObject({ ok: true });
    expect(leerComentarioPlan('☕'.repeat(MAX_COMENTARIO_PLAN))).toMatchObject({ ok: true });
    expect(leerComentarioPlan('a'.repeat(MAX_COMENTARIO_PLAN + 1))).toEqual({ ok: false, mensaje: 'El comentario puede tener hasta 1,000 caracteres.' });
  });

  it('rechaza lo que no es texto', () => {
    expect(leerComentarioPlan(42)).toEqual({ ok: false, mensaje: 'El comentario tiene que ser un texto.' });
    expect(leerComentarioPlan(['a'])).toMatchObject({ ok: false });
  });
});
