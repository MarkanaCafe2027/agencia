// D165: «Otra música» en una pieza de antes de D163 pasa a inglés el prompt de la música con el
// Productor de audio. Sin base: una base falsa solo responde los pasos de la ejecución.

import { describe, expect, it } from 'vitest';
import { INTENTOS_MUSICA_EN_INGLES, musicaEnIngles } from '../../src/montaje.ts';
import type { ConfigAgente, Dependencias } from '../../src/tipos.ts';
import { IAGrabada } from '../ayuda.ts';

const productorAudio: ConfigAgente = {
  agenteId: 'a1',
  clave: 'productor_audio',
  rol: 'especialista',
  modelo: { uuid: 'm1', modelId: 'claude-haiku-5.5', tipoApi: 'openai', rutaApi: null, precioInUsdMtok: null, precioOutUsdMtok: null },
  respaldo: null,
  temperatura: 0.5,
  maxTokensSalida: 4000,
  instruccionesExtra: null,
  skill: 'Eres el Productor de audio',
};

function depsFalsas(ia: IAGrabada) {
  const consultas: string[] = [];
  const db = {
    query: async (sql: string) => {
      consultas.push(sql);
      return { rows: [{ id: 'paso-1' }], rowCount: 1 };
    },
  };
  const deps = {
    db,
    ia,
    marca: 'markana',
    ahora: () => new Date('2026-12-16T01:00:00Z'),
    log: { info() {}, error() {} },
    variables: {},
  } as unknown as Dependencias;
  return { deps, consultas };
}

const EN_ESPANOL = 'Instrumental navideña sobria y cálida, piano suave, 78 pulsos por minuto.';
const EN_INGLES = 'Understated warm holiday instrumental, soft piano and acoustic guitar, 78 bpm, 12 seconds';

describe('musicaEnIngles (D165)', () => {
  it('si la música ya está en inglés no llama a nadie', async () => {
    const ia = new IAGrabada({});
    const { deps } = depsFalsas(ia);
    let cargado = false;
    const r = await musicaEnIngles(deps, 'e1', async () => ((cargado = true), productorAudio), { musica: { prompt: 'warm acoustic guitar, 90 bpm' } }, {});
    expect(r).toBeNull();
    expect(cargado).toBe(false);
    expect(ia.pedidos).toHaveLength(0);
  });

  it('pasa a inglés el prompt en español y conserva lo demás de la música', async () => {
    const ia = new IAGrabada({ productor_audio: [JSON.stringify({ musica: { prompt: EN_INGLES } })] });
    const { deps, consultas } = depsFalsas(ia);
    const audio = { modo: 'una_voz', lineas: [{ voz: 'narradora', texto: 'Hola' }], musica: { prompt: EN_ESPANOL, duracion_s: 12 } };
    const r = await musicaEnIngles(deps, 'e1', async () => productorAudio, audio, {});
    expect(r).toEqual({ ...audio, musica: { prompt: EN_INGLES, duracion_s: 12 } });
    expect(ia.llamadasDe('productor_audio')).toHaveLength(1);
    const pedido = ia.llamadasDe('productor_audio')[0].mensajes[0].contenido;
    expect(pedido).toContain(`«${EN_ESPANOL}»`);
    expect(pedido).toContain('No nombres canciones, villancicos ni artistas.');
    // Queda como un paso de la ejecución del montaje.
    expect(consultas.some((c) => c.includes('insert into pasos_ejecucion'))).toBe(true);
  });

  it('si la primera respuesta sigue en español, pide una corrección', async () => {
    const ia = new IAGrabada({
      productor_audio: [JSON.stringify({ musica: { prompt: 'Piano suave y cálido' } }), JSON.stringify({ musica: { prompt: EN_INGLES } })],
    });
    const { deps } = depsFalsas(ia);
    const r = await musicaEnIngles(deps, 'e1', async () => productorAudio, { musica: { prompt: EN_ESPANOL } }, {});
    expect(r).toEqual({ musica: { prompt: EN_INGLES } });
    const llamadas = ia.llamadasDe('productor_audio');
    expect(llamadas).toHaveLength(2);
    expect(llamadas[1].mensajes.at(-1)!.contenido).toContain('con el prompt en inglés');
  });

  it(`después de ${INTENTOS_MUSICA_EN_INGLES} respuestas que no sirven, da un error claro`, async () => {
    const ia = new IAGrabada({ productor_audio: ['no sé', JSON.stringify({ musica: { prompt: 'Guitarra alegre' } })] });
    const { deps } = depsFalsas(ia);
    await expect(musicaEnIngles(deps, 'e1', async () => productorAudio, { musica: { prompt: EN_ESPANOL } }, {})).rejects.toThrow(
      'El Productor de audio no pudo pasar a inglés el prompt de la música.',
    );
    expect(ia.llamadasDe('productor_audio')).toHaveLength(INTENTOS_MUSICA_EN_INGLES);
  });

  it('también sirve si la música solo estaba en el guion del Productor de video', async () => {
    const ia = new IAGrabada({ productor_audio: [JSON.stringify({ musica: { prompt: EN_INGLES } })] });
    const { deps } = depsFalsas(ia);
    const r = await musicaEnIngles(deps, 'e1', async () => productorAudio, { lineas: [] }, { musica: 'Acústico alegre' });
    expect(r).toEqual({ lineas: [], musica: { prompt: EN_INGLES } });
  });

  it('sin el Productor de audio activo, lo dice', async () => {
    const { deps } = depsFalsas(new IAGrabada({}));
    await expect(musicaEnIngles(deps, 'e1', async () => undefined, { musica: { prompt: EN_ESPANOL } }, {})).rejects.toThrow(
      /no está activo el Productor de audio/,
    );
  });
});
