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
    medios: [],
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

// ---------- J2 (D162): medios en vivo ----------

import { type MedioVista } from '../../lib/agencia';
import {
  AGENTE_DE_MEDIO, aplicarMedio, anuncioMedios, programaMedios, resumenMedios, textoEstadoMedio,
} from '../../lib/vista-agencia';

const medio = (id: string, tipo: MedioVista['tipo'], estado: MedioVista['estado'], extra: Partial<MedioVista> = {}): MedioVista => ({
  id, pieza_id: 'p1', idea: 'Café para tu reunión', tipo, rol: null, proveedor: 'Gemini 2.5 Flash Image (Vertex AI)', estado,
  costo_usd: estado === 'ok' ? 0.039 : null, error: null, creado_en: '2026-12-14T12:01:00Z', terminado_en: estado === 'generando' ? null : '2026-12-14T12:01:12Z',
  ...extra,
});

describe('J2 · medios en vivo', () => {
  const foto: FotoAgencia = {
    agentes: AGENTES,
    ejecucion: { id: 'e1', tipo: 'plan_semanal', estado: 'en_curso', iniciada_en: '2026-12-14T12:00:00Z', terminada_en: null },
    pasos: [paso('1', 'director_arte', 'ok', '00:00', '00:30')],
    medios: [],
    recientes: [],
    ahora: '2026-12-14T12:00:00Z',
  };

  it('cada medio lo genera su agente', () => {
    expect(AGENTE_DE_MEDIO).toEqual({ imagen: 'director_arte', video: 'productor_video', voz: 'productor_audio', musica: 'productor_audio' });
  });

  it('mientras genera, el agente se ve «Generando …»; al terminar vuelve a su paso', () => {
    const e = estadosDeAgentes(AGENTES, foto.pasos, [medio('m1', 'imagen', 'generando'), medio('m2', 'musica', 'generando'), medio('m3', 'video', 'ok')]);
    expect(e.get('director_arte')).toEqual({ estado: 'generando', pasoId: '1', etiqueta: 'Generando imagen', medio: 'imagen' });
    expect(e.get('productor_audio')).toMatchObject({ estado: 'generando', etiqueta: 'Generando música' });
    expect(e.get('productor_video')).toEqual({ estado: 'espera', pasoId: null });
    expect(estadosDeAgentes(AGENTES, foto.pasos, [medio('m1', 'imagen', 'ok')]).get('director_arte')).toEqual({ estado: 'terminado', pasoId: '1' });
  });

  it('aplicarMedio agrega y actualiza los de la ejecución; los de otra no cambian nada', () => {
    const a = aplicarMedio(foto, { ...medio('m1', 'imagen', 'generando'), ejecucion_id: 'e1' });
    expect(a.medios).toHaveLength(1);
    const b = aplicarMedio(a, { ...medio('m1', 'imagen', 'ok'), ejecucion_id: 'e1' });
    expect(b.medios).toEqual([medio('m1', 'imagen', 'ok')]);
    expect(aplicarMedio(b, { ...medio('m9', 'video', 'generando'), ejecucion_id: 'otra' })).toBe(b);
    expect(aplicarMedio({ ...b, ejecucion: null }, { ...medio('m9', 'video', 'generando'), ejecucion_id: null }).medios).toHaveLength(1);
  });

  it('resumen, texto de cada estado y anuncio', () => {
    const lista = [medio('a', 'imagen', 'ok'), medio('b', 'video', 'ok', { costo_usd: 2.4 }), medio('c', 'voz', 'generando'), medio('d', 'video', 'error', { error: 'Límite de gasto' })];
    const r = resumenMedios(lista);
    expect(r).toEqual({ listos: 2, enCurso: 1, conError: 1, gastoUsd: 2.439 });
    expect(anuncioMedios(r)).toBe('Medios: 2 listos, 1 en curso, 1 con error.');
    expect(anuncioMedios(resumenMedios([]))).toBe('');
    expect(textoEstadoMedio(lista[2], '2026-12-14T12:01:07Z')).toBe('Generando… 7 s');
    expect(textoEstadoMedio(lista[0], '')).toBe('Lista en 12 s · US$0.0390');
    expect(textoEstadoMedio(lista[1], '')).toBe('Listo en 12 s · US$2.40');
    expect(textoEstadoMedio(lista[3], '')).toBe('Error: Límite de gasto');
  });

  it('la repetición muestra cada medio generando al empezar y su estado al terminar, 10 veces más rápido', () => {
    const p = programaMedios(foto.ejecucion!, [medio('m1', 'imagen', 'ok'), medio('m2', 'voz', 'generando')]);
    expect(p.map((m) => [m.en, m.medio.id, m.medio.estado])).toEqual([
      [6000, 'm1', 'generando'],
      [6000, 'm2', 'generando'],
      [7200, 'm1', 'ok'],
    ]);
  });
});
