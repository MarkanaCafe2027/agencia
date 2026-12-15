// El worker ejecuta la lista de edición con FFmpeg (Paso 8.5): escenas, cierre, subtítulos
// quemados, voces, música que baja cuando alguien habla y volumen final a -14 LUFS (HU-23 CA2).

import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { correr, correrConSalidas, enCarpeta, FPS } from '../medios/ffmpeg.js';
import type { Edl } from './edl.js';
import { assDe, vttDe } from './subtitulos.js';

export const LUFS_OBJETIVO = -14;
const PICO_MAX = -1.5;
const FUENTE_SUBTITULOS = '@fontsource/dm-sans/files/dm-sans-latin-500-normal.woff';

export interface VideoMontado {
  video: Buffer;
  vtt: string;
  duracion_s: number;
  /** Sonoridad integrada medida en el archivo final; null si el video no tiene audio. */
  lufs: number | null;
}

interface Loudnorm {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

/** El bloque JSON que loudnorm escribe al final de stderr. */
export function leerLoudnorm(errores: string): Loudnorm {
  const inicio = errores.lastIndexOf('{');
  const fin = errores.lastIndexOf('}');
  if (inicio < 0 || fin < inicio) throw new Error('loudnorm no devolvió su medición');
  return JSON.parse(errores.slice(inicio, fin + 1));
}

/** Sonoridad integrada (LUFS) de un archivo con audio. */
export async function medirLufs(ruta: string): Promise<number> {
  const { errores } = await correrConSalidas('ffmpeg', ['-hide_banner', '-nostats', '-i', ruta, '-vn', '-af', `loudnorm=I=${LUFS_OBJETIVO}:TP=${PICO_MAX}:print_format=json`, '-f', 'null', '-']);
  return Number(leerLoudnorm(errores).input_i);
}

const seg = (n: number) => n.toFixed(3);

/**
 * Monta el video. `archivos` trae los bytes de cada clip, voz y música nombrados en la EDL;
 * `cierre` es la imagen ya compuesta del cierre.
 */
export function montar(edl: Edl, archivos: Map<string, Buffer>, cierre: Buffer, ancho: number, alto: number): Promise<VideoMontado> {
  return enCarpeta(async (dir) => {
    const leer = (ruta: string) => {
      const b = archivos.get(ruta);
      if (!b) throw new Error(`Falta el archivo ${ruta} para el montaje`);
      return b;
    };
    const total = edl.duracion_s;

    // 1. Audio: voces en su momento y música debajo, que baja con la voz (sidechain).
    const voces = edl.pistas_audio.filter((p) => p.tipo === 'voz');
    const musica = edl.pistas_audio.find((p) => p.tipo === 'musica');
    let audio: string | null = null;
    if (voces.length || musica) {
      const entradas: string[] = [];
      const filtros: string[] = [];
      for (const [i, v] of voces.entries()) {
        const ruta = join(dir, `voz${i}`);
        await writeFile(ruta, leer(v.archivo));
        entradas.push('-i', ruta);
        const ms = Math.round(v.desde_s * 1000);
        filtros.push(`[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,volume=${v.volumen_db}dB,adelay=${ms}|${ms}[v${i}]`);
      }
      let voz = '';
      if (voces.length) {
        filtros.push(`${voces.map((_, i) => `[v${i}]`).join('')}amix=inputs=${voces.length}:normalize=0:duration=longest,apad,atrim=0:${seg(total)}[voz]`);
        voz = '[voz]';
      }
      let salida: string;
      if (musica) {
        const i = voces.length;
        const ruta = join(dir, 'musica');
        await writeFile(ruta, leer(musica.archivo));
        entradas.push('-stream_loop', '-1', '-i', ruta);
        const fundido = Math.max(0, total - 1);
        filtros.push(
          `[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,atrim=0:${seg(total)},asetpts=PTS-STARTPTS,` +
            `volume=${musica.volumen_db}dB,afade=t=in:d=0.4,afade=t=out:st=${seg(fundido)}:d=1[mus]`,
        );
        if (voz) {
          // Cuánto baja la música bajo la voz: la diferencia entre «sola» y «bajo voz» de la mezcla.
          const baja = Math.max(2, edl.mezcla.musica_sola_db - edl.mezcla.musica_bajo_voz_db);
          const ratio = Math.min(20, Math.max(2, Math.pow(10, baja / 20) * 1.5)).toFixed(1);
          filtros.push(`[voz]asplit=2[vozmix][vozsc]`);
          filtros.push(`[mus][vozsc]sidechaincompress=threshold=0.015:ratio=${ratio}:attack=15:release=350[musb]`);
          filtros.push(`[vozmix][musb]amix=inputs=2:normalize=0:duration=first[mezcla]`);
        } else filtros.push(`[mus]anull[mezcla]`);
        salida = '[mezcla]';
      } else salida = '[voz]';
      const crudo = join(dir, 'mezcla.wav');
      await correr('ffmpeg', ['-v', 'error', '-y', ...entradas, '-filter_complex', filtros.join(';'), '-map', salida, '-t', seg(total), '-ar', '48000', crudo]);

      // 2. Normalización en dos pasadas a -14 LUFS (la segunda, lineal, con lo medido).
      const { errores } = await correrConSalidas('ffmpeg', ['-hide_banner', '-nostats', '-i', crudo, '-af', `loudnorm=I=${LUFS_OBJETIVO}:TP=${PICO_MAX}:LRA=11:print_format=json`, '-f', 'null', '-']);
      const m = leerLoudnorm(errores);
      audio = join(dir, 'audio.wav');
      if (!Number.isFinite(Number(m.input_i))) {
        // Silencio total (no debería pasar): se deja tal cual.
        await copyFile(crudo, audio);
      } else {
        const ln =
          `loudnorm=I=${LUFS_OBJETIVO}:TP=${PICO_MAX}:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:` +
          `measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
        await correr('ffmpeg', ['-v', 'error', '-y', '-i', crudo, '-af', `${ln},aresample=48000`, '-ar', '48000', audio]);
      }
    }

    // 3. Imagen: escenas recortadas o alargadas, el cierre y los subtítulos quemados.
    const entradas: string[] = [];
    const filtros: string[] = [];
    const ajuste = `scale=${ancho}:${alto}:force_original_aspect_ratio=increase,crop=${ancho}:${alto},fps=${FPS},setsar=1,format=yuv420p`;
    for (const [i, p] of edl.pistas_video.entries()) {
      const ruta = join(dir, `clip${i}.mp4`);
      await writeFile(ruta, leer(p.clip));
      entradas.push('-i', ruta);
      const alargar = p.extender_s > 0 ? `,tpad=stop_mode=clone:stop_duration=${seg(p.extender_s)}` : '';
      filtros.push(`[${i}:v]trim=start=${seg(p.recorte[0])}:end=${seg(p.recorte[1])},setpts=PTS-STARTPTS,${ajuste}${alargar}[e${i}]`);
    }
    const n = edl.pistas_video.length;
    await writeFile(join(dir, 'cierre.jpg'), cierre);
    entradas.push('-loop', '1', '-framerate', String(FPS), '-t', seg(edl.cierre.segundos), '-i', join(dir, 'cierre.jpg'));
    filtros.push(`[${n}:v]${ajuste}[cierre]`);
    filtros.push(`${edl.pistas_video.map((_, i) => `[e${i}]`).join('')}[cierre]concat=n=${n + 1}:v=1:a=0[unido]`);

    const fuentes = join(dir, 'fuentes');
    await mkdir(fuentes);
    await copyFile(fileURLToPath(import.meta.resolve(FUENTE_SUBTITULOS)), join(fuentes, 'dm-sans-500.woff'));
    await writeFile(join(dir, 'subtitulos.ass'), assDe(edl.subtitulos, ancho, alto));
    // Rutas relativas: el filtro subtitles no se lleva bien con «:» o «\» de rutas absolutas.
    filtros.push(`[unido]subtitles=subtitulos.ass:fontsdir=fuentes[v]`);

    const conAudio = audio ? ['-i', audio] : [];
    const mapaAudio = audio ? ['-map', `${n + 1}:a`, '-c:a', 'aac', '-b:a', '160k', '-ar', '48000'] : ['-an'];
    await correrEn(dir, 'ffmpeg', [
      '-v', 'error', '-y', ...entradas, ...conAudio, '-filter_complex', filtros.join(';'), '-map', '[v]', ...mapaAudio,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS),
      '-t', seg(total), '-movflags', '+faststart', 'final.mp4',
    ]);
    const final = join(dir, 'final.mp4');
    const duracion = Number((await correr('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', final])).trim());
    return {
      video: await readFile(final),
      vtt: vttDe(edl.subtitulos),
      duracion_s: Math.round(duracion * 100) / 100,
      lufs: audio ? Math.round((await medirLufs(final)) * 10) / 10 : null,
    };
  });
}

/** FFmpeg dentro de la carpeta de trabajo (para las rutas relativas de los subtítulos). */
function correrEn(dir: string, programa: string, args: string[]) {
  return correr(programa, args, { cwd: dir });
}
