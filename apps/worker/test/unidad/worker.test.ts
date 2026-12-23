// Pruebas del worker que no necesitan la base: cliente de IA, JSON, validación del plan,
// marcadores y servidor local.

import type { AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { llenarMarcadores } from '../../src/config.ts';
import { costoUsd } from '../../src/especialista.ts';
import {
  crearClienteOpenCode, ErrorIA, MS_POR_TOKEN, sesionDe, tiempoDePedido, tiempoMaxDesdeEntorno, USER_AGENT,
} from '../../src/ia.ts';
import { protocoloEquipo } from '../../src/orquestador.ts';
import { extraerJson } from '../../src/json.ts';
import { esquemaPieza, fallosDePieza, validarPlan } from '../../src/piezas.ts';
import { crearServidor } from '../../src/servidor-local.ts';
import type { Dependencias, ModeloIA } from '../../src/tipos.ts';
import { HOY, pieza } from '../ayuda.ts';

const modelo = (cambios: Partial<ModeloIA> = {}): ModeloIA => ({
  uuid: 'u1', modelId: 'glm-5.3', tipoApi: 'openai', rutaApi: null, precioInUsdMtok: null, precioOutUsdMtok: null, ...cambios,
});

function fetchFalso(respuesta: unknown, estado = 200) {
  const llamadas: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    llamadas.push({ url, init });
    return new Response(JSON.stringify(respuesta), { status: estado });
  }) as unknown as typeof fetch;
  return { fn, llamadas };
}

const pedido = (m: ModeloIA) => ({
  agente: 'copywriter', modelo: m, sistema: 'Eres el Copywriter', mensajes: [{ rol: 'user' as const, contenido: 'Hola' }],
  temperatura: 0.8, maxTokens: 100,
});

describe('cliente de IA (OpenCode Go)', () => {
  it('llama con formato OpenAI a la ruta estándar y lee choices y usage', async () => {
    const f = fetchFalso({ choices: [{ message: { content: '{"ok":1}' } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
    const ia = crearClienteOpenCode('https://opencode.ai/inference/go/', 'clave-x', f.fn);
    const r = await ia.pedir(pedido(modelo()));
    expect(r).toEqual({ texto: '{"ok":1}', tokensEntrada: 10, tokensSalida: 5 });
    expect(f.llamadas[0].url).toBe('https://opencode.ai/inference/go/v1/chat/completions');
    const cuerpo = JSON.parse(String(f.llamadas[0].init.body));
    expect(cuerpo.messages[0]).toEqual({ role: 'system', content: 'Eres el Copywriter' });
    expect((f.llamadas[0].init.headers as Record<string, string>).authorization).toBe('Bearer clave-x');
  });

  it('llama con formato Anthropic y usa la ruta de modelos_ia', async () => {
    const f = fetchFalso({ content: [{ type: 'text', text: 'hola' }], usage: { input_tokens: 7, output_tokens: 3 } });
    const ia = crearClienteOpenCode('https://opencode.ai/inference/go', 'clave-x', f.fn);
    const r = await ia.pedir(pedido(modelo({ tipoApi: 'anthropic', rutaApi: '/anthropic/v1/messages' })));
    expect(r).toEqual({ texto: 'hola', tokensEntrada: 7, tokensSalida: 3 });
    expect(f.llamadas[0].url).toBe('https://opencode.ai/inference/go/anthropic/v1/messages');
    const cuerpo = JSON.parse(String(f.llamadas[0].init.body));
    expect(cuerpo.system).toBe('Eres el Copywriter');
    expect(cuerpo.max_tokens).toBe(100);
    expect((f.llamadas[0].init.headers as Record<string, string>)['x-api-key']).toBe('clave-x');
  });

  it('D158: cada pedido lleva x-opencode-session y el User-Agent de la agencia, en los dos formatos', async () => {
    for (const m of [modelo(), modelo({ tipoApi: 'anthropic' })]) {
      const f = fetchFalso(m.tipoApi === 'anthropic' ? { content: [{ type: 'text', text: 'hola' }] } : { choices: [{ message: { content: 'hola' } }] });
      const ia = crearClienteOpenCode('https://x', 'k', f.fn);
      await ia.pedir({ ...pedido(m), sesion: sesionDe('6f1c2a9e-0b1d-4c7e-9f00-123456789abc', 'director') });
      await ia.pedir(pedido(m));
      const [con, sin] = f.llamadas.map((l) => l.init.headers as Record<string, string>);
      expect(con['x-opencode-session']).toBe('ses_6f1c2a9e0b1d4c7e9f00123456789abc_director');
      expect(con['user-agent']).toBe(USER_AGENT);
      // Sin sesión propia: una estable por proceso y agente.
      expect(sin['x-opencode-session']).toMatch(/^ses_[0-9a-f]{12}_copywriter$/);
      expect(sin['user-agent']).toBe('markana-agencia/1.0');
    }
  });

  it('convierte un error HTTP en ErrorIA con el estado', async () => {
    const f = fetchFalso({ error: 'ocupado' }, 503);
    const ia = crearClienteOpenCode('https://x', 'k', f.fn);
    await expect(ia.pedir(pedido(modelo()))).rejects.toMatchObject({ name: 'ErrorIA', estado: 503 });
  });

  /** Un fetch que responde según la clave que recibe y anota cuál se usó. */
  function fetchPorClave(estados: Record<string, number>) {
    const usadas: string[] = [];
    const fn = (async (_url: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      const clave = h['x-api-key'] ?? h.authorization.replace('Bearer ', '');
      usadas.push(clave);
      return new Response(JSON.stringify({ choices: [{ message: { content: 'hola' } }] }), { status: estados[clave] ?? 200 });
    }) as unknown as typeof fetch;
    return { fn, usadas };
  }

  it('D179: si la cuenta de una clave está en su límite, usa la siguiente y se queda con ella', async () => {
    const f = fetchPorClave({ a: 429 });
    const ia = crearClienteOpenCode('https://x', ' a , b ', f.fn);
    expect((await ia.pedir(pedido(modelo()))).texto).toBe('hola');
    await ia.pedir(pedido(modelo()));
    expect(f.usadas).toEqual(['a', 'b', 'b']);
  });

  it('D179: cuando la segunda se agota, vuelve a probar la primera', async () => {
    const estados: Record<string, number> = { a: 429 };
    const f = fetchPorClave(estados);
    const ia = crearClienteOpenCode('https://x', 'a,b', f.fn);
    await ia.pedir(pedido(modelo()));
    delete estados.a;
    estados.b = 402;
    await ia.pedir(pedido(modelo()));
    expect(f.usadas).toEqual(['a', 'b', 'b', 'a']);
  });

  it('D179: si todas fallan, cada una se prueba una vez y queda el último estado', async () => {
    const f = fetchPorClave({ a: 429, b: 401 });
    const ia = crearClienteOpenCode('https://x', 'a,b', f.fn);
    await expect(ia.pedir(pedido(modelo()))).rejects.toMatchObject({ name: 'ErrorIA', estado: 401 });
    expect(f.usadas).toEqual(['a', 'b']);
  });

  it('D179: una falla del servidor no cambia de clave', async () => {
    const f = fetchPorClave({ a: 503 });
    const ia = crearClienteOpenCode('https://x', 'a,b', f.fn);
    await expect(ia.pedir(pedido(modelo()))).rejects.toMatchObject({ estado: 503 });
    expect(f.usadas).toEqual(['a']);
  });

  it('una respuesta vacía también es un error', async () => {
    const ia = crearClienteOpenCode('https://x', 'k', fetchFalso({ choices: [{ message: { content: '' } }] }).fn);
    await expect(ia.pedir(pedido(modelo()))).rejects.toBeInstanceOf(ErrorIA);
  });

  it('no arranca sin URL o sin clave', () => {
    expect(() => crearClienteOpenCode('', 'k')).toThrow('OPENCODE_BASE_URL');
    expect(() => crearClienteOpenCode('https://x', '')).toThrow('OPENCODE_KEY');
  });

  it('D159: si se cortó por el límite de tokens sin escribir nada, lo dice (formato OpenAI)', async () => {
    const f = fetchFalso({ choices: [{ message: { content: '' }, finish_reason: 'length' }], usage: { completion_tokens: 100 } });
    const ia = crearClienteOpenCode('https://x', 'k', f.fn);
    await expect(ia.pedir(pedido(modelo()))).rejects.toThrow(
      'glm-5.3 se cortó al llegar al límite de 100 tokens de salida sin escribir la respuesta (los usó al razonar).',
    );
  });

  it('D159: una respuesta a medias por el límite de tokens es un error, no un texto (formato Anthropic)', async () => {
    const f = fetchFalso({ content: [{ type: 'text', text: '{"llamar": {"agente": "estratega", "tarea": "Selecc' }], stop_reason: 'max_tokens' });
    const ia = crearClienteOpenCode('https://x', 'k', f.fn);
    const error = await ia.pedir(pedido(modelo({ modelId: 'kimi-k3.1-pro', tipoApi: 'anthropic' }))).catch((e) => e);
    expect(error).toBeInstanceOf(ErrorIA);
    expect(error.message).toBe('kimi-k3.1-pro se cortó al llegar al límite de 100 tokens de salida.');
  });

  it('D159: una respuesta completa con finish_reason stop pasa igual que antes', async () => {
    const f = fetchFalso({ choices: [{ message: { content: 'hola' }, finish_reason: 'stop' }] });
    const ia = crearClienteOpenCode('https://x', 'k', f.fn);
    expect((await ia.pedir(pedido(modelo()))).texto).toBe('hola');
  });

  it('D159: si el modelo pasa el tiempo máximo, dice cuántos segundos esperó', async () => {
    // Un fetch que solo termina cuando se cancela la señal.
    const colgado = ((_url: string, init: RequestInit) =>
      new Promise((_ok, falla) => init.signal?.addEventListener('abort', () => falla(init.signal?.reason)))) as unknown as typeof fetch;
    // Mínimo de 1 s y 100 tokens a 5 ms (0,5 s): gana el mínimo.
    const ia = crearClienteOpenCode('https://x', 'k', colgado, 1000, 5);
    await expect(ia.pedir(pedido(modelo()))).rejects.toThrow('glm-5.3 no respondió en 1 s.');
  });

  it('D160: con muchos tokens de salida, la llamada espera más que el mínimo', async () => {
    const colgado = ((_url: string, init: RequestInit) =>
      new Promise((_ok, falla) => init.signal?.addEventListener('abort', () => falla(init.signal?.reason)))) as unknown as typeof fetch;
    // Mínimo de 1 s, pero 100 tokens a 20 ms piden 2 s.
    const ia = crearClienteOpenCode('https://x', 'k', colgado, 1000, 20);
    await expect(ia.pedir(pedido(modelo()))).rejects.toThrow('glm-5.3 no respondió en 2 s.');
  });

  it('D160: 20 ms por token y nunca menos de 5 minutos', () => {
    expect(MS_POR_TOKEN).toBe(20);
    expect(tiempoDePedido(300_000, 4000)).toBe(300_000);
    expect(tiempoDePedido(300_000, 16000)).toBe(320_000);
    expect(tiempoDePedido(300_000, 32000)).toBe(640_000);
  });

  it('D159: el tiempo máximo sale de IA_TIEMPO_MAX_MS; sin un número válido, 5 minutos', () => {
    expect(tiempoMaxDesdeEntorno(undefined)).toBe(300_000);
    expect(tiempoMaxDesdeEntorno('')).toBe(300_000);
    expect(tiempoMaxDesdeEntorno('abc')).toBe(300_000);
    expect(tiempoMaxDesdeEntorno('0')).toBe(300_000);
    expect(tiempoMaxDesdeEntorno('90000')).toBe(90_000);
  });
});

describe('protocolo del Director (D159)', () => {
  it('pide tareas breves, sin copiar respuestas completas, y comillas escapadas', () => {
    const texto = protocoloEquipo([]);
    expect(texto).toContain('Escribe tareas breves');
    expect(texto).toContain('nunca copies completa la respuesta de otro especialista');
    expect(texto).toContain('escapa las comillas dobles');
  });
});

describe('extraerJson', () => {
  it('acepta JSON con cercas de código o con una frase alrededor', () => {
    expect(extraerJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extraerJson('Aquí va: {"a":2} listo')).toEqual({ a: 2 });
  });
  it('falla si no hay JSON', () => {
    expect(() => extraerJson('nada')).toThrow('no trae un objeto JSON');
  });
});

describe('validarPlan', () => {
  const plan = (piezas: unknown[]) => ({ semana: HOY, resumen: 'r', piezas });

  it('acepta un plan de 5 a 10 piezas dentro de los 7 días', () => {
    expect(validarPlan(plan([1, 2, 3, 4, 5].map((n) => pieza(n))), HOY).ok).toBe(true);
  });
  it('rechaza menos de 5 o más de 10 piezas', () => {
    expect(validarPlan(plan([pieza(0)]), HOY)).toMatchObject({ ok: false });
    expect(validarPlan(plan(Array.from({ length: 11 }, (_, n) => pieza(n))), HOY)).toMatchObject({ ok: false });
  });
  it('rechaza el objetivo "visitas" y un modo_fuente viejo', () => {
    const r = validarPlan(plan([0, 1, 2, 3].map((n) => pieza(n)).concat([pieza(4, { objetivo: 'visitas', modo_fuente: 'desde_foto' })])), HOY);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/objetivo/);
    expect(!r.ok && r.error).toMatch(/modo_fuente/);
  });
  it('acepta linkedin como red', () => {
    expect(validarPlan(plan([1, 2, 3, 4, 5].map((n) => pieza(n, { red: 'linkedin' }))), HOY).ok).toBe(true);
  });
  it('HU-17 CA3: una fecha de relevancia 5 necesita una pieza con esa fecha en su contexto', () => {
    const piezas = [1, 2, 3, 4, 5].map((n) => pieza(n));
    const fechas = [{ fecha: '2026-12-17', nombre: 'Día del Café' }];
    const r = validarPlan(plan(piezas), HOY, { fechas });
    expect(!r.ok && r.error).toMatch(/faltan piezas para estas fechas de relevancia 5: Día del Café \(2026-12-17\)/);
    piezas[0] = pieza(1, { contexto: { tipo: 'fecha', referencia: 'día del cafe', distritos: [] } });
    expect(validarPlan(plan(piezas), HOY, { fechas }).ok).toBe(true);
  });
  it('HU-07 CA2: rechaza un plan con menos de 3 combinaciones distintas', () => {
    const r = validarPlan(plan([0, 1, 2, 4, 3].map((n) => pieza(n))), HOY);
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.error).toMatch(/2 combinación\(es\).*al menos 3/);
  });
});

describe('fallosDePieza (HU-07)', () => {
  const p = (n: number, cambios: Record<string, unknown> = {}) => esquemaPieza.parse(pieza(n, cambios));
  it('una pieza completa no tiene fallos', () => {
    for (const n of [0, 3, 5]) expect(fallosDePieza(p(n))).toEqual([]);
  });
  it('pide un motivo de 20 caracteres o más y el contexto', () => {
    const f = fallosDePieza(p(0, { motivo: 'Porque sí.', contexto: null }));
    expect(f.join(' ')).toMatch(/motivo tiene 10 caracteres/);
    expect(f.join(' ')).toMatch(/Falta el contexto/);
  });
  it('texto con imagen sin prompt y carrusel fuera de 3 a 10', () => {
    expect(fallosDePieza(p(0, { arte: {} })).join(' ')).toMatch(/prompt de imagen/);
    expect(fallosDePieza(p(5, { arte: { prompts: [{ prompt: 'a' }] } })).join(' ')).toMatch(/3 a 10 imágenes; trae 1/);
  });
  it('un video necesita escena y formato de video; vale la escena del guion', () => {
    const f = fallosDePieza(p(0, { combinacion: 'texto_video', formato: 'imagen', arte: {} }));
    expect(f.join(' ')).toMatch(/al menos una escena/);
    expect(f.join(' ')).toMatch(/no como imagen/);
    expect(fallosDePieza(p(0, { combinacion: 'solo_video', formato: 'reel', arte: {}, guion: { escenas: [{ visual: 'Manos con un frappé' }] } }))).toEqual([]);
  });
  it('foto tal cual: pide la referencia y no pide prompts', () => {
    expect(fallosDePieza(p(0, { modo_fuente: 'foto_tal_cual', arte: {} })).join(' ')).toMatch(/referencias vacío/);
    expect(fallosDePieza(p(0, { modo_fuente: 'foto_tal_cual', arte: {}, referencias: ['x'] }))).toEqual([]);
  });
});

describe('llenarMarcadores y costo', () => {
  it('reemplaza los marcadores y falla si falta uno', () => {
    expect(llenarMarcadores('Hola {{marca}}', { marca: 'Markana Café' })).toBe('Hola Markana Café');
    expect(() => llenarMarcadores('{{marca}} {{tono}}', { marca: 'M' })).toThrow('tono');
    expect(() => llenarMarcadores('{{inventado}}', { inventado: 'x' })).toThrow('inventado');
  });
  it('calcula el costo con el precio por millón de tokens', () => {
    expect(costoUsd(modelo({ precioInUsdMtok: 0.5, precioOutUsdMtok: 2 }), 1000, 500)).toBe(0.0015);
    expect(costoUsd(modelo(), 1000, 500)).toBeNull();
  });
});

describe('servidor local', () => {
  async function conServidor(prueba: (url: string, terminadas: Promise<{ tarea: string; ok: boolean }>) => Promise<void>) {
    let avisar!: (v: { tarea: string; ok: boolean }) => void;
    const terminadas = new Promise<{ tarea: string; ok: boolean }>((r) => (avisar = r));
    const deps = { log: { info: () => {}, error: () => {} } } as unknown as Dependencias;
    const servidor = crearServidor(() => deps, (tarea, ok) => avisar({ tarea, ok }));
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
    const { port } = servidor.address() as AddressInfo;
    try {
      await prueba(`http://127.0.0.1:${port}`, terminadas);
    } finally {
      servidor.close();
    }
  }

  it('responde 400 con el formato de error si la tarea no existe', async () => {
    await conServidor(async (url) => {
      const r = await fetch(`${url}/lanzar`, { method: 'POST', body: JSON.stringify({ tarea: 'borrar_todo' }) });
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({
        error: { codigo: 'TAREA_INVALIDA', mensaje: expect.stringContaining('plan_semanal') },
      });
    });
  });

  it('responde 400 si el cuerpo no es JSON o las variables no son textos', async () => {
    await conServidor(async (url) => {
      const a = await fetch(`${url}/lanzar`, { method: 'POST', body: '{no' });
      expect((await a.json()).error.codigo).toBe('JSON_INVALIDO');
      const b = await fetch(`${url}/lanzar`, { method: 'POST', body: JSON.stringify({ tarea: 'plan_semanal', variables: { n: 1 } }) });
      expect((await b.json()).error.codigo).toBe('VARIABLES_INVALIDAS');
    });
  });

  it('acepta una tarea con 202 y la corre en segundo plano', async () => {
    await conServidor(async (url, terminadas) => {
      const r = await fetch(`${url}/lanzar`, { method: 'POST', body: JSON.stringify({ tarea: 'metricas' }) });
      expect(r.status).toBe(202);
      expect(await r.json()).toEqual({ aceptada: true, tarea: 'metricas' });
      // Sin base de datos la tarea termina con error, pero el servidor sigue vivo.
      expect(await terminadas).toEqual({ tarea: 'metricas', ok: false });
      expect((await fetch(`${url}/salud`)).status).toBe(200);
    });
  });

  it('404 con el formato de error para otras rutas', async () => {
    await conServidor(async (url) => {
      const r = await fetch(`${url}/otra`);
      expect(r.status).toBe(404);
      expect((await r.json()).error.codigo).toBe('NO_EXISTE');
    });
  });
});
