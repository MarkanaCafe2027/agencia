// I1 (Paso 14, HU-34, D150): la consultora se llena sin activarla. Ajustes › Marca y Redes
// funcionan con la marca apagada; todo lo demás responde 423; MARCAS_ACTIVAS apaga una marca
// aunque su base diga que está encendida. Necesita la base local:
//   docker compose up -d db && npm run test:db

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const RAIZ = join(import.meta.dirname, '..', '..', '..', '..');
if (existsSync(join(RAIZ, '.env'))) process.loadEnvFile(join(RAIZ, '.env'));

function clave(nombre: string): string {
  const v = process.env[nombre];
  if (!v) throw new Error(`Falta ${nombre} en .env`);
  return v;
}

Object.assign(process.env, {
  AUTH_MODO: 'local',
  CORREO_DUENO: 'dueno@ejemplo.com',
  DB_HOST: process.env.DB_HOST_PRUEBAS ?? '127.0.0.1',
  DB_PORT: process.env.DB_PORT_PRUEBAS ?? '5432',
  DB_PASS_PANEL_MARKANA: clave('CLAVE_PANEL_MARKANA'),
  DB_PASS_PANEL_CONSULTORA: clave('CLAVE_PANEL_CONSULTORA'),
});
delete process.env.MARCAS_ACTIVAS;

const { cerrarPools } = await import('../../lib/db');
const rutaMarca = await import('../../app/api/[marca]/marca/route');
const rutaRedes = await import('../../app/api/[marca]/redes/route');
const rutaInicio = await import('../../app/api/[marca]/inicio/route');
const rutaSesion = await import('../../app/api/sesion/route');

const admin = (base: string) =>
  new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), database: base, user: 'postgres', password: clave('POSTGRES_PASSWORD') });
const adminM = admin('markana');
const adminC = admin('consultora');

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
});
afterAll(async () => {
  delete process.env.MARCAS_ACTIVAS;
  await adminM.end();
  await adminC.end();
  await cerrarPools();
});

const params = <P>(p: P) => ({ params: Promise.resolve(p) });
const peticion = (metodo: string, cuerpo?: unknown) =>
  new Request('http://panel/x', {
    method: metodo,
    headers: cuerpo === undefined ? undefined : { 'content-type': 'application/json' },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
const ficha = async (a: pg.Pool) => (await a.query('select propuesta, publico, tono, reglas from marca')).rows[0];

describe('HU-34: Ajustes › Marca con la consultora apagada', () => {
  it('CA1: guardar la ficha la guarda en la base consultora (y no toca Markana)', async () => {
    const antesM = await ficha(adminM);
    const r = await rutaMarca.PATCH(
      peticion('PATCH', { propuesta: '  Consultoría de TI para pymes.  ', publico: 'Gerentes de pymes de Lima.', tono: 'Experto y claro.' }),
      params({ marca: 'consultora' }),
    );
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({
      nombre: 'Consultora de TI',
      propuesta: 'Consultoría de TI para pymes.',
      publico: 'Gerentes de pymes de Lima.',
      tono: 'Experto y claro.',
      activa: false,
    });
    expect(await ficha(adminC)).toMatchObject({ propuesta: 'Consultoría de TI para pymes.', tono: 'Experto y claro.', reglas: { activa: false } });
    expect(await ficha(adminM)).toEqual(antesM);

    // Un texto vacío borra el campo.
    const b = await rutaMarca.PATCH(peticion('PATCH', { tono: '   ' }), params({ marca: 'consultora' }));
    expect((await b.json()).tono).toBe('');
    expect((await ficha(adminC)).tono).toBeNull();
  });

  it('GET lee la ficha con la marca apagada', async () => {
    const r = await rutaMarca.GET(peticion('GET'), params({ marca: 'consultora' }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ nombre: 'Consultora de TI', color: '#1F4E79', activa: false });
  });

  it('valida: no enciende la marca ni acepta otros campos, textos ni largos', async () => {
    const casos: [unknown, RegExp][] = [
      [{ activa: true }, /sobra: activa/],
      [{ nombre: 'Otra' }, /sobra: nombre/],
      [{ tono: 3 }, /tono es un texto/],
      [{ tono: 'x'.repeat(2001) }, /más de 2000/],
      [{}, /Manda propuesta/],
    ];
    for (const [cuerpo, mensaje] of casos) {
      const r = await rutaMarca.PATCH(peticion('PATCH', cuerpo), params({ marca: 'consultora' }));
      expect(r.status).toBe(400);
      const { error } = await r.json();
      expect(error.codigo).toBe('DATOS_INVALIDOS');
      expect(error.mensaje).toMatch(mensaje);
    }
    expect((await ficha(adminC)).reglas).toEqual({ activa: false });
  });

  it('Redes: lista las cuentas de la marca con la marca apagada', async () => {
    await adminC.query(`insert into cuentas_sociales (red, handle, publica_auto) values ('linkedin', 'Consultora de TI', false)`);
    const r = await rutaRedes.GET(peticion('GET'), params({ marca: 'consultora' }));
    expect(r.status).toBe(200);
    const redes = await r.json();
    expect(redes).toHaveLength(1);
    expect(redes[0]).toMatchObject({ red: 'linkedin', handle: 'Consultora de TI', publica_auto: false, activa: true });
    // Markana ve las suyas, nunca las de la consultora.
    const m = await (await rutaRedes.GET(peticion('GET'), params({ marca: 'markana' }))).json();
    expect(m.some((x: { handle: string }) => x.handle === 'Consultora de TI')).toBe(false);
  });
});

// Todas las rutas /api/{marca}/...: las de Ajustes funcionan con la marca apagada; el resto, 423.
const API = join(import.meta.dirname, '..', '..', 'app', 'api', '[marca]');
const AJUSTES = ['agentes', 'distritos', 'estilo', 'fechas', 'marca', 'medios', 'preferencias', 'redes', 'temas-vetados', 'voces'];
const METODOS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

function rutas(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return rutas(p);
    return n === 'route.ts' ? [p] : [];
  });
}

const esAjustes = (ruta: string) => {
  const partes = ruta.split('/');
  return AJUSTES.includes(partes[0]) && !partes.includes('muestra');
};

describe('HU-34 CA3: con la consultora apagada, lo que no es de Ajustes responde 423', () => {
  const todas = rutas(API).map((f) => ({ f, ruta: relative(API, f).split(sep).slice(0, -1).join('/') }));

  it('hay rutas de los dos grupos', () => {
    expect(todas.filter((r) => esAjustes(r.ruta)).length).toBeGreaterThanOrEqual(15);
    expect(todas.filter((r) => !esAjustes(r.ruta)).length).toBeGreaterThanOrEqual(30);
  });

  it('cada método de cada ruta', async () => {
    const vistos: string[] = [];
    for (const { f, ruta } of todas) {
      const mod = (await import(f)) as Record<string, unknown>;
      for (const m of METODOS) {
        const manejar = mod[m] as ((req: Request, ctx: unknown) => Promise<Response>) | undefined;
        if (!manejar) continue;
        const p = { marca: 'consultora', id: '00000000-0000-0000-0000-000000000000', clave: 'cliente', tipo: 'imagen', accion: 'aprobar', resto: ['nada'] };
        const r = await manejar(peticion(m, m === 'GET' || m === 'DELETE' ? undefined : {}), params(p));
        const nombre = `${m} /api/consultora/${ruta}`;
        if (esAjustes(ruta)) expect(r.status, nombre).not.toBe(423);
        else {
          expect(r.status, nombre).toBe(423);
          expect((await r.json()).error.codigo, nombre).toBe('MARCA_APAGADA');
        }
        vistos.push(nombre);
      }
    }
    expect(vistos).toContain('POST /api/consultora/ejecuciones');
    expect(vistos).toContain('POST /api/consultora/voces/[clave]/muestra');
    expect(vistos).toContain('PATCH /api/consultora/voces/[clave]');
  });
});

describe('MARCAS_ACTIVAS (Paso 14.1, D150)', () => {
  it('una marca fuera de la lista cuenta como apagada aunque su base diga que está encendida', async () => {
    await adminC.query(`update marca set reglas = '{"activa": true}'`);
    try {
      process.env.MARCAS_ACTIVAS = 'markana';
      expect((await rutaInicio.GET(peticion('GET'), params({ marca: 'consultora' }))).status).toBe(423);
      expect((await rutaInicio.GET(peticion('GET'), params({ marca: 'markana' }))).status).toBe(200);
      const sesion = await (await rutaSesion.GET(new Request('http://panel/api/sesion'))).json();
      expect(sesion.marcas.map((m: { slug: string; activa: boolean }) => [m.slug, m.activa])).toEqual([
        ['markana', true],
        ['consultora', false],
      ]);
      // Ajustes sigue abierto.
      expect((await rutaMarca.GET(peticion('GET'), params({ marca: 'consultora' }))).status).toBe(200);

      process.env.MARCAS_ACTIVAS = 'markana, consultora';
      expect((await rutaInicio.GET(peticion('GET'), params({ marca: 'consultora' }))).status).toBe(200);
    } finally {
      delete process.env.MARCAS_ACTIVAS;
      await adminC.query(`update marca set reglas = '{"activa": false}'`);
    }
  });

  it('sin la variable (en local) manda la base: la consultora sigue apagada', async () => {
    expect((await rutaInicio.GET(peticion('GET'), params({ marca: 'consultora' }))).status).toBe(423);
  });
});
