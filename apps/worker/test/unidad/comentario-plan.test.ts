// D167: el comentario del dueño llega al pedido del Director.

import { describe, expect, it } from 'vitest';
import { textoComentarioDueno } from '../../src/plan-semanal.ts';

describe('textoComentarioDueno', () => {
  it('sin comentario no agrega nada', () => {
    for (const v of [undefined, null, '', '   ', 42]) expect(textoComentarioDueno(v)).toBe('');
  });

  it('cita el comentario y recuerda que mandan las reglas de la marca', () => {
    const t = textoComentarioDueno('  Quiero mover los baby showers de enero.  ');
    expect(t).toBe(
      ' El dueño escribió lo que espera de este plan: «Quiero mover los baby showers de enero.». Tenlo en cuenta al elegir las piezas y al escribir cada encargo,' +
        ' siempre dentro de las reglas de la marca: si pide algo que las rompe, no lo hagas.',
    );
  });
});
