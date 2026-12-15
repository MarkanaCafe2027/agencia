// F3c (HU-12, D143): qué especialistas corren, qué se copia de la original y qué pasa con los medios.

import { describe, expect, it } from 'vitest';
import { esquemaPieza } from '../../src/piezas.ts';
import { copiarNoMarcado, especialistasPara, marcados, queMedios, validarAlternativas } from '../../src/rehacer.ts';
import { pieza } from '../ayuda.ts';

const P = (cambios: Record<string, unknown> = {}) => esquemaPieza.parse(pieza(0, cambios));

describe('rehacer: reglas de copia', () => {
  it('sin nada marcado o con «todo» se cambia todo', () => {
    expect(marcados([]).size).toBe(7);
    expect(marcados(['todo']).size).toBe(7);
    expect([...marcados(['texto', 'audio', 'raro'])]).toEqual(['texto', 'audio']);
  });

  it('solo corren los especialistas de lo marcado', () => {
    expect(especialistasPara(marcados(['texto']))).toEqual(['copywriter']);
    expect(especialistasPara(marcados(['audio']))).toEqual(['productor_audio', 'editor_video']);
    expect(especialistasPara(marcados(['horario']))).toEqual(['estratega']);
    expect(especialistasPara(marcados([]))).not.toContain('investigador');
  });

  it('lo no marcado se copia de la original', () => {
    const o = P();
    const alt = P({ texto: 'Otro texto. Reserva tu fecha.', fecha: '2026-12-19', red: 'facebook', arte: { prompts: [{ prompt: 'x' }] } });
    const r = copiarNoMarcado(o, alt, marcados(['texto']));
    expect(r).toMatchObject({ texto: 'Otro texto. Reserva tu fecha.', fecha: o.fecha, red: o.red, arte: o.arte });
    expect(copiarNoMarcado(o, alt, marcados(['horario', 'red']))).toMatchObject({ texto: o.texto, fecha: '2026-12-19', red: 'facebook' });
  });

  it('los medios se copian si la forma no cambia; con solo audio en un video, se vuelve a montar', () => {
    const img = P();
    expect(queMedios(img, img, marcados(['texto']))).toBe('copiar');
    expect(queMedios(img, img, marcados(['imagen']))).toBe('regenerar');
    expect(queMedios(img, P({ formato: 'historia' }), marcados(['formato']))).toBe('regenerar');
    const video = P({ combinacion: 'texto_video', formato: 'reel' });
    expect(queMedios(video, video, marcados(['audio']))).toBe('remontar');
    expect(queMedios(video, video, marcados(['video']))).toBe('regenerar');
    expect(queMedios(video, video, marcados(['texto']))).toBe('copiar');
    const texto = P({ combinacion: 'solo_texto', arte: {} });
    expect(queMedios(texto, texto, marcados([]))).toBe('ninguno');
  });

  it('la respuesta del Director se completa con la original y exige N alternativas distintas', () => {
    const o = P();
    const m = marcados(['texto']);
    const ok = validarAlternativas({ piezas: [{ texto: 'Uno. Reserva tu fecha.' }, { texto: 'Dos. Reserva tu fecha.' }], cambios: ['a'] }, o, m, 2);
    expect(ok.ok && ok.valor.cambios).toEqual(['a', 'Alternativa con tu comentario.']);
    expect(ok.ok && ok.valor.piezas[1].red).toBe(o.red);
    expect(validarAlternativas({ piezas: [{ texto: 'Uno.' }] }, o, m, 2)).toMatchObject({ ok: false, error: 'pedí 2 alternativas y llegaron 1' });
    expect(validarAlternativas({ piezas: [{ texto: o.texto }] }, o, m, 1)).toMatchObject({ ok: false });
  });
});
