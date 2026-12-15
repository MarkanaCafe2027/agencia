// Pruebas de lógica del panel sin base ni servidor: acceso (HU-01), marcas (HU-02) y color.

import { exportJWK, generateKeyPair, SignJWT, createLocalJWKSet, type JWK } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { comprobarArranque, correoDe, ENCABEZADO_IAP, usarClavesIap } from '../../lib/auth';
import { aspectoDe, avisoFormato, etiquetaContexto } from '../../lib/combinacion';
import { contraste, textoSobre } from '../../lib/color';
import { db } from '../../lib/db';
import { ErrorApi, respuestaDesdeError } from '../../lib/errores';
import { esMarca } from '../../lib/marcas';

const AUDIENCIA = '/projects/123/locations/us-central1/services/panel';
const DUENO = 'dueno@ejemplo.com';
const iap = { AUTH_MODO: 'iap', CORREO_DUENO: DUENO, IAP_AUDIENCE: AUDIENCIA };
const local = { AUTH_MODO: 'local', CORREO_DUENO: DUENO };

describe('arranque', () => {
  it('local sin K_SERVICE arranca', () => {
    expect(() => comprobarArranque(local)).not.toThrow();
  });
  it('local con K_SERVICE se niega a arrancar (HU-01)', () => {
    expect(() => comprobarArranque({ ...local, K_SERVICE: 'panel' })).toThrow(/K_SERVICE/);
  });
  it('exige AUTH_MODO válido, CORREO_DUENO y, con IAP, la audiencia', () => {
    expect(() => comprobarArranque({ CORREO_DUENO: DUENO })).toThrow(/AUTH_MODO/);
    expect(() => comprobarArranque({ AUTH_MODO: 'local' })).toThrow(/CORREO_DUENO/);
    expect(() => comprobarArranque({ AUTH_MODO: 'iap', CORREO_DUENO: DUENO })).toThrow(/IAP_AUDIENCE/);
    expect(() => comprobarArranque(iap)).not.toThrow();
  });
});

describe('acceso local', () => {
  it('entras como CORREO_DUENO', async () => {
    expect(await correoDe(new Headers(), local)).toBe(DUENO);
  });
  it('aun si alguien salta el arranque, con K_SERVICE responde 403', async () => {
    await expect(correoDe(new Headers(), { ...local, K_SERVICE: 'panel' })).rejects.toMatchObject({
      estado: 403,
      codigo: 'SIN_ACCESO',
    });
  });
});

describe('acceso con IAP', () => {
  let privada: CryptoKey;
  let otraPrivada: CryptoKey;

  beforeAll(async () => {
    const par = await generateKeyPair('ES256');
    const otro = await generateKeyPair('ES256');
    privada = par.privateKey;
    otraPrivada = otro.privateKey;
    const jwk: JWK = { ...(await exportJWK(par.publicKey)), kid: 'clave-1', alg: 'ES256' };
    usarClavesIap(createLocalJWKSet({ keys: [jwk] }));
  });
  afterAll(() => usarClavesIap(null));

  async function firmar(opciones: { email?: string; aud?: string; iss?: string; exp?: string | number; clave?: CryptoKey }) {
    return new SignJWT({ email: opciones.email ?? DUENO })
      .setProtectedHeader({ alg: 'ES256', kid: 'clave-1' })
      .setIssuer(opciones.iss ?? 'https://cloud.google.com/iap')
      .setAudience(opciones.aud ?? AUDIENCIA)
      .setIssuedAt()
      .setExpirationTime(opciones.exp ?? '10m')
      .sign(opciones.clave ?? privada);
  }
  const con = (jwt: string) => new Headers({ [ENCABEZADO_IAP]: jwt });
  const rechaza = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ estado: 403, codigo: 'SIN_ACCESO' });

  it('acepta el JWT válido del dueño', async () => {
    expect(await correoDe(con(await firmar({})), iap)).toBe(DUENO);
  });
  it('acepta el correo sin importar mayúsculas', async () => {
    expect(await correoDe(con(await firmar({ email: 'Dueno@Ejemplo.com' })), iap)).toBe('Dueno@Ejemplo.com');
  });
  it('rechaza sin encabezado', () => rechaza(correoDe(new Headers(), iap)));
  it('rechaza otra cuenta (HU-01 CA2)', async () => rechaza(correoDe(con(await firmar({ email: 'otra@ejemplo.com' })), iap)));
  it('rechaza otra audiencia', async () => rechaza(correoDe(con(await firmar({ aud: '/projects/9/otro' })), iap)));
  it('rechaza otro emisor', async () => rechaza(correoDe(con(await firmar({ iss: 'https://otro' })), iap)));
  it('rechaza un JWT vencido', async () =>
    rechaza(correoDe(con(await firmar({ exp: Math.floor(Date.now() / 1000) - 60 })), iap)));
  it('rechaza una firma de otra clave', async () => rechaza(correoDe(con(await firmar({ clave: otraPrivada })), iap)));
  it('rechaza basura', () => rechaza(correoDe(con('no.es.jwt'), iap)));
});

describe('marcas y conexiones', () => {
  it('solo conoce markana y consultora', () => {
    expect(esMarca('markana')).toBe(true);
    expect(esMarca('consultora')).toBe(true);
    expect(esMarca('otra')).toBe(false);
    expect(esMarca('')).toBe(false);
    expect(esMarca('MARKANA')).toBe(false);
  });
  it('db() con una marca desconocida falla con 404 MARCA_DESCONOCIDA (HU-02)', () => {
    expect(() => db('otra')).toThrow(ErrorApi);
    try {
      db('../markana');
    } catch (e) {
      expect(e).toMatchObject({ estado: 404, codigo: 'MARCA_DESCONOCIDA' });
    }
  });
  it('db() exige la clave del panel de esa marca', () => {
    const antes = { ...process.env };
    process.env.DB_HOST = 'localhost';
    delete process.env.DB_PASS_PANEL_CONSULTORA;
    expect(() => db('consultora')).toThrow(/DB_PASS_PANEL_CONSULTORA/);
    process.env = antes;
  });
});

describe('errores', () => {
  it('usan el formato { error: { codigo, mensaje } }', async () => {
    const r = respuestaDesdeError(new ErrorApi(423, 'MARCA_APAGADA', 'Apagada'));
    expect(r.status).toBe(423);
    expect(await r.json()).toEqual({ error: { codigo: 'MARCA_APAGADA', mensaje: 'Apagada' } });
  });
  it('un error inesperado es 500 sin detalles internos', async () => {
    const original = console.error;
    console.error = () => {};
    const r = respuestaDesdeError(new Error('password=secreta'));
    console.error = original;
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain('secreta');
  });
});

describe('color', () => {
  it('negro sobre verde Markana y blanco sobre el azul de la consultora', () => {
    expect(textoSobre('#34C29A')).toBe('#1B1B1B');
    expect(textoSobre('#1F4E79')).toBe('#FFFFFF');
  });
  it('verde oscuro sobre blanco se lee bien y verde Markana no (por eso los títulos van en verde oscuro)', () => {
    expect(contraste('#12916B', '#FFFFFF')).toBeGreaterThanOrEqual(3.5);
    expect(contraste('#34C29A', '#FFFFFF')).toBeLessThan(4.5);
  });
});

describe('selector de marca', () => {
  it('cambia de marca en la misma pantalla (HU-02)', async () => {
    const { rutaEnMarca } = await import('../../lib/marcas');
    expect(rutaEnMarca('/markana/semana', 'consultora')).toBe('/consultora/semana');
    expect(rutaEnMarca('/markana/inicio', 'consultora')).toBe('/consultora/inicio');
    expect(rutaEnMarca('/markana/pieza/123', 'consultora')).toBe('/consultora/semana');
    expect(rutaEnMarca('/', 'consultora')).toBe('/consultora/inicio');
  });
});

describe('HU-07 · combinación y formato por red', () => {
  it('etiqueta del contexto', () => {
    expect(etiquetaContexto({ tipo: 'fecha', referencia: 'Día del Café Peruano' })).toBe('Fecha: Día del Café Peruano');
    expect(etiquetaContexto({ tipo: 'tendencia', referencia: '#CoffeeCart' })).toBe('Tendencia: #CoffeeCart');
    expect(etiquetaContexto(null)).toBeNull();
  });
  it('proporción: vertical para reels, videos, historias y estados; 4:5 para publicaciones; nada para solo texto', () => {
    expect(['reel', 'video', 'historia', 'estado'].map((f) => aspectoDe(f, 'texto_video'))).toEqual(['9:16', '9:16', '9:16', '9:16']);
    expect(aspectoDe('imagen', 'texto_imagen')).toBe('4:5');
    expect(aspectoDe('carrusel', 'texto_carrusel')).toBe('4:5');
    expect(aspectoDe('post', 'solo_texto')).toBeNull();
  });
  it('aviso de formato al cambiar la red', () => {
    expect(avisoFormato('imagen', 'texto_imagen', 'tiktok')).toMatch(/^TikTok pide un medio vertical 9:16 y esta pieza es imagen 4:5/);
    expect(avisoFormato('post', 'solo_texto', 'whatsapp')).toMatch(/esta pieza es solo texto/);
    expect(avisoFormato('historia', 'texto_imagen', 'linkedin')).toMatch(/^LinkedIn no tiene historias/);
    expect(avisoFormato('reel', 'texto_video', 'tiktok')).toBeNull();
    expect(avisoFormato('imagen', 'texto_imagen', 'facebook')).toBeNull();
  });
});

describe('montos en dólares (D155)', () => {
  it('un costo por carácter no sale en cero; los demás siguen igual', async () => {
    const { usd } = await import('../../lib/formato');
    expect(usd(0.00003)).toBe('US$0.00003');
    expect(usd(0.039)).toBe('US$0.0390');
    expect(usd(0.2)).toBe('US$0.2000');
    expect(usd(1.75, 2)).toBe('US$1.75');
    expect(usd(0)).toBe('US$0.00');
    expect(usd(null)).toBe('—');
  });
});
