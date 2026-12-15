// Cliente mínimo de la Graph API de Meta para publicar (Paso 7.2, HU-24) y leer métricas (7.3, HU-27).
// Instagram: crear el contenedor, esperar a que esté listo, publicarlo y leer su enlace.
// Facebook: publicar en la página (foto, video o solo texto).
// Métricas: los insights de cada publicación, acumulados desde que salió.
// Las pruebas reemplazan `pedir` por respuestas grabadas: nunca llaman a Meta.

export const VERSION_GRAPH = process.env.META_GRAPH_VERSION ?? 'v23.0';
const BASE = 'https://graph.facebook.com';

/** Error de Meta con su código (190 = token vencido o inválido). */
export class ErrorMeta extends Error {
  constructor(
    mensaje: string,
    readonly codigo: number | null = null,
    readonly subcodigo: number | null = null,
  ) {
    super(mensaje);
    this.name = 'ErrorMeta';
  }
  get tokenVencido(): boolean {
    return this.codigo === 190;
  }
}

export interface Pedido {
  metodo: 'GET' | 'POST';
  /** Ruta sin la versión, por ejemplo "/17841400000000000/media". */
  ruta: string;
  parametros: Record<string, string>;
}

export type Pedir = (p: Pedido) => Promise<{ estado: number; cuerpo: unknown }>;

/** Pedido real por HTTPS. El token va en el cuerpo o en la consulta, nunca en el registro. */
export const pedirHttp: Pedir = async ({ metodo, ruta, parametros }) => {
  const url = new URL(`${BASE}/${VERSION_GRAPH}${ruta}`);
  let cuerpo: URLSearchParams | undefined;
  if (metodo === 'GET') for (const [k, v] of Object.entries(parametros)) url.searchParams.set(k, v);
  else cuerpo = new URLSearchParams(parametros);
  const r = await fetch(url, { method: metodo, body: cuerpo, signal: AbortSignal.timeout(60_000) });
  return { estado: r.status, cuerpo: await r.json().catch(() => null) };
};

export type TipoMedio = 'imagen' | 'video' | 'texto';

export interface Publicacion {
  idExterno: string;
  enlace: string | null;
}

export interface OpcionesEspera {
  /** Cada cuánto se pregunta el estado del contenedor (10 s). */
  cadaMs: number;
  /** Tope de espera: 5 minutos para video. */
  maximoMs: number;
  dormir: (ms: number) => Promise<void>;
}

export const ESPERA_REAL: OpcionesEspera = {
  cadaMs: 10_000,
  maximoMs: 5 * 60_000,
  dormir: (ms) => new Promise((ok) => setTimeout(ok, ms)),
};

/** Métricas de una publicación, como las guarda la tabla metricas. null = la red no la da. */
export interface MetricasMeta {
  alcance: number | null;
  reproducciones: number | null;
  guardados: number | null;
  compartidos: number | null;
  comentarios: number | null;
  clics: number | null;
  mensajes: number | null;
}

/** Valor de un insight: values[0].value (lifetime) o total_value.value. */
function valorInsight(data: unknown, nombre: string): number | null {
  if (!Array.isArray(data)) return null;
  const m = data.find((d) => d && (d as { name?: string }).name === nombre) as
    | { values?: { value?: unknown }[]; total_value?: { value?: unknown } }
    | undefined;
  const v = m?.total_value?.value ?? m?.values?.[0]?.value;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

export class ClienteMeta {
  constructor(
    private readonly pedir: Pedir = pedirHttp,
    private readonly espera: OpcionesEspera = ESPERA_REAL,
  ) {}

  private async llamar(metodo: Pedido['metodo'], ruta: string, parametros: Record<string, string>) {
    const { estado, cuerpo } = await this.pedir({ metodo, ruta, parametros });
    const c = (cuerpo ?? {}) as { error?: { message?: string; code?: number; error_subcode?: number } } & Record<string, unknown>;
    if (estado >= 400 || c.error) {
      throw new ErrorMeta(c.error?.message ?? `Meta respondió ${estado}.`, c.error?.code ?? null, c.error?.error_subcode ?? null);
    }
    return c;
  }

  /** Instagram: imagen o video (Reel o historia). `formato` decide el media_type. */
  async publicarInstagram(
    cuenta: string,
    token: string,
    datos: { formato: string; url: string; tipo: Exclude<TipoMedio, 'texto'>; texto: string },
  ): Promise<Publicacion> {
    const historia = /historia/i.test(datos.formato);
    const parametros: Record<string, string> = { access_token: token };
    if (datos.tipo === 'video') {
      parametros.video_url = datos.url;
      parametros.media_type = historia ? 'STORIES' : 'REELS';
    } else {
      parametros.image_url = datos.url;
      if (historia) parametros.media_type = 'STORIES';
    }
    if (!historia) parametros.caption = datos.texto;

    const contenedor = String((await this.llamar('POST', `/${cuenta}/media`, parametros)).id);
    await this.esperarContenedor(contenedor, token, datos.tipo === 'video');
    const publicado = String((await this.llamar('POST', `/${cuenta}/media_publish`, { creation_id: contenedor, access_token: token })).id);
    const info = await this.llamar('GET', `/${publicado}`, { fields: 'permalink', access_token: token }).catch(() => ({}) as Record<string, unknown>);
    return { idExterno: publicado, enlace: typeof info.permalink === 'string' ? info.permalink : null };
  }

  /** Pregunta el estado del contenedor cada 10 s hasta FINISHED (tope de 5 min en video, 1 min en imagen). */
  private async esperarContenedor(id: string, token: string, video: boolean) {
    const maximo = video ? this.espera.maximoMs : Math.min(this.espera.maximoMs, 60_000);
    for (let esperado = 0; ; esperado += this.espera.cadaMs) {
      const r = await this.llamar('GET', `/${id}`, { fields: 'status_code,status', access_token: token });
      const estado = String(r.status_code ?? '');
      if (estado === 'FINISHED' || estado === 'PUBLISHED') return;
      if (estado === 'ERROR' || estado === 'EXPIRED') {
        throw new ErrorMeta(`Meta no pudo procesar el archivo (${estado}${r.status ? `: ${String(r.status)}` : ''}).`);
      }
      if (esperado >= maximo) throw new ErrorMeta(`Meta no terminó de procesar el archivo en ${Math.round(maximo / 60_000)} minutos.`);
      await this.espera.dormir(this.espera.cadaMs);
    }
  }

  /** Facebook: foto, video o solo texto en la página, con el token de la página. */
  async publicarFacebook(
    pagina: string,
    token: string,
    datos: { url: string | null; tipo: TipoMedio; texto: string },
  ): Promise<Publicacion> {
    let r: Record<string, unknown>;
    if (datos.tipo === 'imagen') {
      r = await this.llamar('POST', `/${pagina}/photos`, { url: datos.url!, caption: datos.texto, access_token: token });
    } else if (datos.tipo === 'video') {
      r = await this.llamar('POST', `/${pagina}/videos`, { file_url: datos.url!, description: datos.texto, access_token: token });
    } else {
      r = await this.llamar('POST', `/${pagina}/feed`, { message: datos.texto, access_token: token });
    }
    const id = String(r.post_id ?? r.id);
    return { idExterno: id, enlace: `https://www.facebook.com/${id}` };
  }

  /**
   * Instagram: insights de una publicación. Las historias no tienen guardados ni comentarios
   * (sus respuestas cuentan como comentarios); `views` solo cuenta como reproducciones en video.
   */
  async metricasInstagram(media: string, token: string, datos: { formato: string; video: boolean }): Promise<MetricasMeta> {
    const historia = /historia/i.test(datos.formato);
    const pedidas = historia ? 'reach,views,shares,replies' : 'reach,views,saved,shares,comments';
    const r = await this.llamar('GET', `/${media}/insights`, { metric: pedidas, access_token: token });
    const v = (n: string) => valorInsight(r.data, n);
    return {
      alcance: v('reach'),
      reproducciones: datos.video ? v('views') : null,
      guardados: historia ? null : v('saved'),
      compartidos: v('shares'),
      comentarios: historia ? v('replies') : v('comments'),
      clics: null,
      mensajes: null,
    };
  }

  /** Facebook: alcance y clics de los insights; compartidos y comentarios de la publicación. */
  async metricasFacebook(publicacion: string, token: string, datos: { video: boolean }): Promise<MetricasMeta> {
    const metricas = ['post_impressions_unique', 'post_clicks', ...(datos.video ? ['post_video_views'] : [])].join(',');
    const [insights, post] = await Promise.all([
      this.llamar('GET', `/${publicacion}/insights`, { metric: metricas, access_token: token }),
      this.llamar('GET', `/${publicacion}`, { fields: 'shares,comments.summary(true).limit(0)', access_token: token }),
    ]);
    const v = (n: string) => valorInsight(insights.data, n);
    const compartidos = (post.shares as { count?: unknown } | undefined)?.count;
    const comentarios = (post.comments as { summary?: { total_count?: unknown } } | undefined)?.summary?.total_count;
    return {
      alcance: v('post_impressions_unique'),
      reproducciones: datos.video ? v('post_video_views') : null,
      guardados: null,
      compartidos: typeof compartidos === 'number' ? compartidos : 0,
      comentarios: typeof comentarios === 'number' ? comentarios : null,
      clics: v('post_clicks'),
      mensajes: null,
    };
  }
}
