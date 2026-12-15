// Voz y música simuladas para local (MEDIOS_MODO=simulado, Paso 8.1): sin costo y sin cuentas.
// La voz sale de espeak-ng, en español latinoamericano, con un tono distinto para cada clave del
// catálogo, así un diálogo se distingue. La música es un acorde suave hecho con FFmpeg.

import { correr, enCarpeta } from '../medios/ffmpeg.js';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { GeneradorMusica, GeneradorVoz, PedidoMusica, PedidoVoz } from './tipos.js';

/** Tono (0 a 99) por voz: la narradora más aguda, el barista más grave. */
const TONO: Record<string, number> = { narradora: 62, barista: 30, cliente: 50 };

export function vozSimulada(): GeneradorVoz {
  return {
    async hablar(p: PedidoVoz) {
      const tono = TONO[p.voz.clave] ?? 45;
      const bytes = await enCarpeta(async (dir) => {
        const salida = join(dir, 'voz.wav');
        await correr('espeak-ng', ['-v', 'es-419', '-s', '155', '-p', String(tono), '-w', salida, '--', p.texto]);
        return readFile(salida);
      });
      return { bytes, mime: 'audio/wav' as const, costoUsd: 0 };
    },
  };
}

export function musicaSimulada(): GeneradorMusica {
  return {
    async componer(p: PedidoMusica) {
      const s = Math.max(1, Math.min(Math.ceil(p.segundos), 60));
      // Do mayor suave con un leve vaivén de volumen: suena a fondo, no a pitido.
      const notas = [261.63, 329.63, 392.0, 523.25];
      const entradas = notas.flatMap((f) => ['-f', 'lavfi', '-i', `sine=frequency=${f}:sample_rate=48000:duration=${s}`]);
      const filtro = `${notas.map((_, i) => `[${i}:a]`).join('')}amix=inputs=${notas.length}:normalize=1,tremolo=f=0.5:d=0.4,afade=t=in:d=0.8,afade=t=out:st=${Math.max(0, s - 1)}:d=1,volume=0.6[a]`;
      const bytes = await enCarpeta(async (dir) => {
        const salida = join(dir, 'musica.wav');
        await correr('ffmpeg', ['-v', 'error', '-y', ...entradas, '-filter_complex', filtro, '-map', '[a]', '-ac', '2', salida]);
        return readFile(salida);
      });
      return { bytes, mime: 'audio/wav' as const, costoUsd: 0 };
    },
  };
}
