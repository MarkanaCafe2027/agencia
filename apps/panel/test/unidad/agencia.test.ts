// HU-32: lógica de la vista Agencia de Marketing (estados, eventos, repetición y escena).

import { describe, expect, it } from 'vitest';
import { resumir, type AgenteVista, type FotoAgencia, type PasoVista } from '../../lib/agencia';
import { aplicarPaso, estadosDeAgentes, posiciones, programaRepeticion, transcurrido } from '../../lib/vista-agencia';

const AGENTES: AgenteVista[] = [
  { clave: 'director', nombre: 'Director', rol: 'orquestador', modelo: 'kimi-k3.1-pro' },
  ...['analista', 'community', 'copywriter', 'director_arte', 'editor_video', 'estratega', 'investigador', 'productor_audio', 'productor_video'].map(
    (clave) => ({ clave, nombre: clave, rol: 'especialista' as const, modelo: 'glm-5.3' }),
  ),
];

const paso = (id: string, agente: string, estado: PasoVista['estado'], creado: string, actualizado = creado): PasoVista => ({
  id,
  agente,
  estado,
  creado_en: `2026-12-14T12:${creado}Z`,
  actualizado_en: `2026-12-14T12:${actualizado}Z`,
});

describe('estadosDeAgentes', () => {
  it('cada agente toma el estado de su último paso; sin pasos, en espera', () => {
    const e = estadosDeAgentes(AGENTES, [
      paso('3', 'director', 'pensando', '00:30'),
      paso('1', 'director', 'ok', '00:00'),
      paso('2', 'copywriter', 'error', '00:10'),
      paso('4', 'estratega', 'ok', '00:20'),
    ]);
    expect(e.size).toBe(10);
    expect(e.get('director')).toEqual({ estado: 'pensando', pasoId: '3' });
    expect(e.get('copywriter')).toEqual({ estado: 'error', pasoId: '2' });
    expect(e.get('estratega')).toEqual({ estado: 'terminado', pasoId: '4' });
    expect(e.get('analista')).toEqual({ estado: 'espera', pasoId: null });
  });
});

describe('aplicarPaso', () => {
  const foto: FotoAgencia = {
    agentes: AGENTES,
    ejecucion: { id: 'e1', tipo: 'plan_semanal', estado: 'en_curso', iniciada_en: '2026-12-14T12:00:00Z', terminada_en: null },
    pasos: [paso('1', 'director', 'pensando', '00:00')],
    recientes: [],
    ahora: '2026-12-14T12:00:00Z',
  };
  it('agrega un paso nuevo y cambia el estado de uno que ya estaba', () => {
    const a = aplicarPaso(foto, { id: '2', agente: 'investigador', estado: 'pensando', ejecucion_id: 'e1' }, '2026-12-14T12:01:00Z')!;
    expect(a.pasos.map((p) => [p.id, p.estado])).toEqual([['1', 'pensando'], ['2', 'pensando']]);
    const b = aplicarPaso(a, { id: '1', agente: 'director', estado: 'ok', ejecucion_id: 'e1' }, '2026-12-14T12:02:00Z')!;
    expect(b.pasos[0]).toMatchObject({ estado: 'ok', creado_en: '2026-12-14T12:00:00Z', actualizado_en: '2026-12-14T12:02:00Z' });
    expect(foto.pasos[0].estado).toBe('pensando'); // no cambia la foto original
  });
  it('un paso de otra ejecución pide la foto nueva (null)', () => {
    expect(aplicarPaso(foto, { id: '9', agente: 'director', estado: 'pensando', ejecucion_id: 'e2' }, foto.ahora)).toBeNull();
    expect(aplicarPaso({ ...foto, ejecucion: null }, { id: '9', agente: 'director', estado: 'pensando', ejecucion_id: 'e2' }, foto.ahora)).toBeNull();
  });
});

describe('programaRepeticion', () => {
  it('reproduce los pasos 10 veces más rápido: pensando al empezar y su estado final al terminar', () => {
    const ejecucion = { id: 'e1', tipo: 'plan_semanal', estado: 'ok', iniciada_en: '2026-12-14T12:00:00Z', terminada_en: '2026-12-14T12:02:00Z' };
    const p = programaRepeticion(ejecucion, [
      paso('1', 'director', 'ok', '00:00', '00:20'),
      paso('2', 'investigador', 'error', '00:30', '01:00'),
      paso('3', 'copywriter', 'pensando', '01:10'),
    ]);
    expect(p.map((m) => [m.en, m.paso.id, m.paso.estado])).toEqual([
      [0, '1', 'pensando'],
      [2000, '1', 'ok'],
      [3000, '2', 'pensando'],
      [6000, '2', 'error'],
      [7000, '3', 'pensando'],
    ]);
  });
});

describe('escena y textos', () => {
  it('el Director al centro y 9 escritorios en un círculo de radio 4', () => {
    const p = posiciones(AGENTES);
    expect(p.get('director')).toEqual([0, 0, 0]);
    const otros = [...p.entries()].filter(([c]) => c !== 'director');
    expect(otros).toHaveLength(9);
    for (const [, [x, y, z]] of otros) {
      expect(Math.hypot(x, z)).toBeCloseTo(4, 6);
      expect(y).toBe(0);
    }
    expect(new Set(otros.map(([, v]) => v.join())).size).toBe(9);
  });
  it('transcurrido', () => {
    expect(transcurrido('2026-12-14T12:00:00Z', '2026-12-14T12:00:09Z')).toBe('9 s');
    expect(transcurrido('2026-12-14T12:00:00Z', '2026-12-14T12:02:05Z')).toBe('2 min 05 s');
    expect(transcurrido('2026-12-14T12:00:00Z', '2026-12-14T13:04:00Z')).toBe('1 h 04 min');
    expect(transcurrido('2026-12-14T12:00:00Z', '2026-12-14T11:00:00Z')).toBe('0 s');
  });
  it('resumir corta la salida en una palabra', () => {
    expect(resumir(null)).toBeNull();
    expect(resumir('Corto.')).toBe('Corto.');
    const largo = 'palabra '.repeat(60);
    const r = resumir(largo)!;
    expect(r.length).toBeLessThanOrEqual(281);
    expect(r.endsWith('palabra…')).toBe(true);
  });
});
