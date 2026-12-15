// Interfaz común de voz y música (Pasos 8.3 y 8.4). Igual que en imagen y video, el interruptor
// de medios_config solo cambia cuál se usa: el simulado (local) y los adaptadores reales.

export type TipoAudio = 'voz' | 'musica';

/** Una voz del catálogo de la marca (tabla voces). */
export interface Voz {
  clave: string;
  vozId: string;
  idioma: string;
  /** Estilo por defecto de la voz. */
  estilo: string | null;
}

export interface PedidoVoz {
  texto: string;
  voz: Voz;
  /** Cómo decir esta línea (Productor de audio). Se suma al estilo de la voz. */
  estilo?: string;
}

export interface PedidoMusica {
  prompt: string;
  /** Duración del video: la pista se recorta o se repite al montar. */
  segundos: number;
}

export interface AudioGenerado {
  bytes: Buffer;
  mime: 'audio/wav' | 'audio/mpeg';
  costoUsd: number;
}

export interface GeneradorVoz {
  hablar(p: PedidoVoz): Promise<AudioGenerado>;
}

export interface GeneradorMusica {
  componer(p: PedidoMusica): Promise<AudioGenerado>;
}

/** La frase de muestra de Ajustes › Voces (HU-31), con el tono y el llamado de la marca (D127). */
export const FRASE_MUESTRA = 'Hola, somos Markana. Llevamos el café a tu evento. Escríbenos por WhatsApp y reserva tu fecha.';

/** Lyria entrega pistas de unos 30 s y cobra por pista. */
export const SEGUNDOS_PISTA_MUSICA = 30;

export const EXTENSION_AUDIO: Record<AudioGenerado['mime'], string> = { 'audio/wav': 'wav', 'audio/mpeg': 'mp3' };
