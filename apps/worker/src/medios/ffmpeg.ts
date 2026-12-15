// FFmpeg dentro del contenedor del worker (Paso 8.1): clips con acercamiento lento y unión de
// clips. Trabaja en una carpeta temporal que se borra al terminar.

import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const FPS = 30;

export async function correr(programa: string, args: string[], o: { cwd?: string } = {}): Promise<string> {
  return (await correrConSalidas(programa, args, o)).salida;
}

/** Como `correr`, pero también entrega lo que el programa escribió en stderr (loudnorm informa ahí). */
export function correrConSalidas(programa: string, args: string[], o: { cwd?: string } = {}): Promise<{ salida: string; errores: string }> {
  return new Promise((resolve, reject) => {
    const p = spawn(programa, args, { stdio: ['ignore', 'pipe', 'pipe'], cwd: o.cwd });
    let salida = '';
    let errores = '';
    p.stdout.on('data', (d) => (salida += d));
    p.stderr.on('data', (d) => (errores += d));
    p.on('error', (e) => reject(new Error(`No pude correr ${programa}: ${e.message}`)));
    p.on('close', (codigo) =>
      codigo === 0 ? resolve({ salida, errores }) : reject(new Error(`${programa} terminó con ${codigo}: ${errores.trim().split('\n').slice(-3).join(' ')}`)),
    );
  });
}

export async function enCarpeta<T>(trabajo: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), 'medios-'));
  try {
    return await trabajo(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const H264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];

/** Un clip MP4 de `segundos` a partir de una imagen, con un acercamiento lento al centro. */
export function clipConAcercamiento(imagen: Buffer, ancho: number, alto: number, segundos: number): Promise<Buffer> {
  const cuadros = Math.max(1, Math.round(segundos * FPS));
  return enCarpeta(async (dir) => {
    await writeFile(join(dir, 'entrada.jpg'), imagen);
    const filtro =
      `scale=${ancho * 2}:-2,` +
      `zoompan=z='min(zoom+0.0008,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${cuadros}:s=${ancho}x${alto}:fps=${FPS}`;
    await correr('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-i', join(dir, 'entrada.jpg'), '-vf', filtro, '-frames:v', String(cuadros), ...H264, join(dir, 'salida.mp4')]);
    return readFile(join(dir, 'salida.mp4'));
  });
}

/**
 * Une clips en uno solo, del tamaño pedido. Vuelve a codificar, así acepta clips de distintos
 * proveedores (tamaño, cuadros por segundo o códec diferentes). Sin audio: voces y música van en E3.
 */
export function unirClips(clips: Buffer[], ancho: number, alto: number): Promise<Buffer> {
  return enCarpeta(async (dir) => {
    const entradas: string[] = [];
    const ajustes: string[] = [];
    for (const [i, c] of clips.entries()) {
      const ruta = join(dir, `clip${i}.mp4`);
      await writeFile(ruta, c);
      entradas.push('-i', ruta);
      ajustes.push(
        `[${i}:v]scale=${ancho}:${alto}:force_original_aspect_ratio=increase,crop=${ancho}:${alto},fps=${FPS},setsar=1[v${i}]`,
      );
    }
    const filtro = `${ajustes.join(';')};${clips.map((_, i) => `[v${i}]`).join('')}concat=n=${clips.length}:v=1:a=0[v]`;
    await correr('ffmpeg', ['-v', 'error', '-y', ...entradas, '-filter_complex', filtro, '-map', '[v]', '-an', ...H264, join(dir, 'unido.mp4')]);
    return readFile(join(dir, 'unido.mp4'));
  });
}

/** Duración en segundos de un video (con ffprobe). */
export function duracion(video: Buffer): Promise<number> {
  return enCarpeta(async (dir) => {
    await writeFile(join(dir, 'v.mp4'), video);
    const s = await correr('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', join(dir, 'v.mp4')]);
    return Number(s.trim());
  });
}

/**
 * Deja un video de proveedor en el tamaño de la pieza: recorta sin deformar, 30 cuadros por
 * segundo, sin audio y como mucho `segundos` de largo (los proveedores cobran clips de 5 u 8 s).
 */
export function ajustarVideo(video: Buffer, ancho: number, alto: number, segundos: number): Promise<Buffer> {
  return enCarpeta(async (dir) => {
    await writeFile(join(dir, 'entrada.mp4'), video);
    const filtro = `scale=${ancho}:${alto}:force_original_aspect_ratio=increase,crop=${ancho}:${alto},fps=${FPS},setsar=1`;
    await correr('ffmpeg', ['-v', 'error', '-y', '-i', join(dir, 'entrada.mp4'), '-t', String(segundos), '-vf', filtro, '-an', ...H264, join(dir, 'salida.mp4')]);
    return readFile(join(dir, 'salida.mp4'));
  });
}
