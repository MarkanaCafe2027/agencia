// F3b (D142): Ajustes › Público (HU-16), Calendario (HU-17) y Temas vetados (HU-19) contra la base
// local, con sus criterios de aceptación. Necesita: docker compose up -d db && npm run test:db

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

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
  LANZADOR: 'local',
});

const C = await import('../../lib/contexto');
const P = await import('../../lib/piezas');
const { datosInicio } = await import('../../lib/inicio');
const { buscarDistritos, DISTRITOS_LIMA } = await import('../../lib/distritos-lima');
const { db, cerrarPools } = await import('../../lib/db');
const rutaDistritos = await import('../../app/api/[marca]/distritos/route');
const rutaDistrito = await import('../../app/api/[marca]/distritos/[id]/route');
const rutaFechas = await import('../../app/api/[marca]/fechas/route');
const rutaFecha = await import('../../app/api/[marca]/fechas/[id]/route');
const rutaTemas = await import('../../app/api/[marca]/temas-vetados/route');
const rutaTema = await import('../../app/api/[marca]/temas-vetados/[id]/route');

const admin = (base: string) =>
  new pg.Pool({ host: process.env.DB_HOST, port: Number(process.env.DB_PORT), database: base, user: 'postgres', password: clave('POSTGRES_PASSWORD') });
const adminM = admin('markana');
const adminC = admin('consultora');

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
});
afterAll(async () => {
  await adminM.end();
  await adminC.end();
  await cerrarPools();
});
const TEMAS_011 = [
  'política y elecciones', 'tragedias, accidentes y fallecimientos', 'religión, salvo saludos en feriados religiosos',
  'rivalidades entre clubes de fútbol', 'competidores mencionados por nombre',
];

beforeEach(async () => {
  await adminM.query(`delete from fechas_clave where tipo in ('local', 'marca') or fecha >= '2028-01-01'`);
  await adminM.query('delete from distritos_objetivo');
  await adminM.query(`delete from temas_vetados where tema <> all($1)`, [TEMAS_011]);
  await adminM.query('update temas_vetados set activo = true');
});

const ctx = <P extends Record<string, string>>(params: P, marca = 'markana') => ({ params: Promise.resolve({ marca, ...params }) });
const pedir = (metodo: string, cuerpo?: unknown, url = 'http://panel/api') =>
  new Request(url, { method: metodo, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
const error = async (r: Response) => ({ estado: r.status, codigo: (await r.json()).error?.codigo });

describe('HU-16 · Ajustes › Público', () => {
  it('la lista fija tiene los 43 distritos de Lima y los 7 del Callao, todos en el Perú', () => {
    expect(DISTRITOS_LIMA.filter((d) => d.provincia === 'Lima')).toHaveLength(43);
    expect(DISTRITOS_LIMA.filter((d) => d.provincia === 'Callao')).toHaveLength(7);
    expect(new Set(DISTRITOS_LIMA.map((d) => d.nombre)).size).toBe(50);
    for (const d of DISTRITOS_LIMA) {
      expect(d.latitud).toBeGreaterThan(-18.5);
      expect(d.longitud).toBeGreaterThan(-82);
    }
    expect(buscarDistritos('mira').map((d) => d.nombre)).toEqual(['Miraflores', 'San Juan de Miraflores']);
    expect(buscarDistritos('RIMAC').map((d) => d.nombre)).toEqual(['Rímac']);
  });

  it('CA1: agregar Miraflores con prioridad 5 la deja en la lista con sus coordenadas', async () => {
    const r = await rutaDistritos.POST(pedir('POST', { nombre: 'Miraflores', prioridad: 5, latitud: -12.121, longitud: -77.03 }), ctx({}));
    expect(r.status).toBe(201);
    const lista = await (await rutaDistritos.GET(pedir('GET'), ctx({}))).json();
    expect(lista).toEqual([
      { id: expect.any(String), nombre: 'Miraflores', prioridad: 5, latitud: -12.121, longitud: -77.03, notas: null, activo: true, fechas: 0 },
    ]);
    // Cada marca tiene sus distritos: la consultora no lo ve.
    expect((await adminC.query('select count(*)::int as n from distritos_objetivo')).rows[0].n).toBe(0);
  });

  it('CA2: coordenadas fuera del Perú responden 400 COORDENADAS', async () => {
    expect(await error(await rutaDistritos.POST(pedir('POST', { nombre: 'Madrid', latitud: 40.4, longitud: -3.7 }), ctx({})))).toEqual({
      estado: 400,
      codigo: 'COORDENADAS',
    });
    const d = await C.crearDistrito(db('markana'), { nombre: 'Surco' });
    expect(await error(await rutaDistrito.PATCH(pedir('PATCH', { longitud: -60 }), ctx({ id: d.id })))).toEqual({ estado: 400, codigo: 'COORDENADAS' });
  });

  it('nombre único, prioridad de 1 a 5 y notas hasta 500', async () => {
    await C.crearDistrito(db('markana'), { nombre: 'Barranco' });
    expect(await error(await rutaDistritos.POST(pedir('POST', { nombre: 'Barranco' }), ctx({})))).toEqual({ estado: 409, codigo: 'DISTRITO_REPETIDO' });
    expect(await error(await rutaDistritos.POST(pedir('POST', { nombre: 'Lince', prioridad: 6 }), ctx({})))).toEqual({ estado: 400, codigo: 'PRIORIDAD' });
    expect(await error(await rutaDistritos.POST(pedir('POST', { nombre: 'Lince', notas: 'x'.repeat(501) }), ctx({})))).toEqual({
      estado: 400,
      codigo: 'DATOS_INVALIDOS',
    });
  });

  it('un distrito usado en una fecha clave no se borra: se desactiva', async () => {
    const usado = await C.crearDistrito(db('markana'), { nombre: 'Miraflores', prioridad: 5 });
    const libre = await C.crearDistrito(db('markana'), { nombre: 'Lince' });
    await C.crearFecha(db('markana'), { fecha: '2027-05-20', nombre: 'Aniversario de Miraflores', tipo: 'local', distrito_id: usado.id });
    expect(await (await rutaDistrito.DELETE(pedir('DELETE'), ctx({ id: usado.id }))).json()).toEqual({ borrado: false, desactivado: true });
    expect(await (await rutaDistrito.DELETE(pedir('DELETE'), ctx({ id: libre.id }))).json()).toEqual({ borrado: true, desactivado: false });
    expect((await C.listarDistritos(db('markana'))).map((d) => [d.nombre, d.activo])).toEqual([['Miraflores', false]]);
    expect(await C.hayDistritosActivos(db('markana'))).toBe(false);
  });
});

describe('HU-17 · Ajustes › Calendario', () => {
  it('CA1: con 011 están los 16 feriados de 2027 y las fechas comerciales', async () => {
    const r = await rutaFechas.GET(pedir('GET', undefined, 'http://panel/api?desde=2027-01-01&hasta=2027-12-31'), ctx({}));
    const fechas: { tipo: string; nombre: string }[] = await r.json();
    expect(fechas.filter((f) => f.tipo === 'feriado')).toHaveLength(16);
    expect(fechas.filter((f) => f.tipo === 'comercial').map((f) => f.nombre)).toContain('Día del Café Peruano');
  });

  it('CA2: una fecha local sin distrito responde 400', async () => {
    expect(await error(await rutaFechas.POST(pedir('POST', { fecha: '2027-03-10', nombre: 'Feria del barrio', tipo: 'local' }), ctx({})))).toEqual({
      estado: 400,
      codigo: 'DISTRITO_OBLIGATORIO',
    });
  });

  it('fecha y nombre obligatorios, sin repetir el par, y repetir cada año crea la del año siguiente', async () => {
    expect(await error(await rutaFechas.POST(pedir('POST', { fecha: '2027-13-01', nombre: 'Mala', tipo: 'marca' }), ctx({})))).toEqual({
      estado: 400,
      codigo: 'FECHA_INVALIDA',
    });
    expect((await rutaFechas.POST(pedir('POST', { nombre: 'Sin fecha', tipo: 'marca' }), ctx({}))).status).toBe(400);
    const r = await rutaFechas.POST(pedir('POST', { fecha: '2027-04-14', nombre: 'Aniversario de Markana', tipo: 'marca', relevancia: 5, repetir_cada_anio: true }), ctx({}));
    expect(r.status).toBe(201);
    expect((await r.json()).map((f: { fecha: string }) => f.fecha)).toEqual(['2027-04-14', '2028-04-14']);
    expect(await error(await rutaFechas.POST(pedir('POST', { fecha: '2027-04-14', nombre: 'Aniversario de Markana', tipo: 'marca' }), ctx({})))).toEqual({
      estado: 409,
      codigo: 'FECHA_REPETIDA',
    });
    expect(C.mismoDiaAnioSiguiente('2028-02-29')).toBe('2029-02-28');
  });

  it('PATCH y DELETE de una fecha', async () => {
    const [f] = await C.crearFecha(db('markana'), { fecha: '2027-09-01', nombre: 'Vuelta al cole', tipo: 'marca' });
    const r = await rutaFecha.PATCH(pedir('PATCH', { relevancia: 4, idea_base: 'Café para papás que madrugan' }), ctx({ id: f.id }));
    expect(await r.json()).toMatchObject({ relevancia: 4, idea_base: 'Café para papás que madrugan', tipo: 'marca' });
    expect(await error(await rutaFecha.PATCH(pedir('PATCH', { tipo: 'local' }), ctx({ id: f.id })))).toEqual({ estado: 400, codigo: 'DISTRITO_OBLIGATORIO' });
    expect((await rutaFecha.DELETE(pedir('DELETE'), ctx({ id: f.id }))).status).toBe(200);
    expect(await error(await rutaFecha.DELETE(pedir('DELETE'), ctx({ id: f.id })))).toEqual({ estado: 404, codigo: 'FECHA_NO_EXISTE' });
  });

  it('CA4: desde el 1 de diciembre de 2027, sin fechas de 2028, Inicio avisa', async () => {
    const aviso = async (iso: string) => (await datosInicio(db('markana'), 'markana', new Date(iso))).avisos.find((a) => a.tipo === 'calendario');
    expect(await aviso('2027-12-01T15:00:00Z')).toEqual({
      tipo: 'calendario',
      mensaje: 'Carga el calendario de 2028',
      fecha: '2027-12-01',
      enlace: '/markana/ajustes#calendario',
    });
    expect(await aviso('2027-11-30T15:00:00Z')).toBeUndefined();
    await C.crearFecha(db('markana'), { fecha: '2028-01-01', nombre: 'Año Nuevo', tipo: 'feriado' });
    expect(await aviso('2027-12-01T15:00:00Z')).toBeUndefined();
  });
});

describe('HU-19 · Ajustes › Temas vetados', () => {
  it('trae los 5 temas de 011 con sus palabras clave de 012', async () => {
    const temas: { tema: string; palabras: string[] }[] = await (await rutaTemas.GET(pedir('GET'), ctx({}))).json();
    expect(temas).toHaveLength(5);
    expect(temas.find((t) => t.tema === 'política y elecciones')!.palabras).toContain('candidato');
  });

  it('tema de 3 a 120 caracteres y único', async () => {
    expect(await error(await rutaTemas.POST(pedir('POST', { tema: 'no' }), ctx({})))).toEqual({ estado: 400, codigo: 'TEMA_INVALIDO' });
    expect(await error(await rutaTemas.POST(pedir('POST', { tema: 'política y elecciones' }), ctx({})))).toEqual({ estado: 409, codigo: 'TEMA_REPETIDO' });
    const r = await rutaTemas.POST(pedir('POST', { tema: 'Competencia directa', palabras: ['Café Rival', 'café rival', 'Otro Cart'] }), ctx({}));
    expect(r.status).toBe(201);
    const t = await r.json();
    expect(t.palabras).toEqual(['Café Rival', 'Otro Cart']);
    expect((await rutaTema.DELETE(pedir('DELETE'), ctx({ id: t.id }))).status).toBe(200);
  });

  it('CA2 en el panel: un texto con un candidato sale con alerta; apagado el tema, no', async () => {
    const reglas = await P.reglasEstilo(db('markana'));
    expect(P.fallosDe('Café para ver al candidato. Reserva tu fecha.', reglas)).toEqual(['Toca un tema vetado (política y elecciones): "candidato".']);
    const { rows } = await adminM.query(`select id from temas_vetados where tema = 'política y elecciones'`);
    const r = await rutaTema.PATCH(pedir('PATCH', { activo: false }), ctx({ id: rows[0].id }));
    expect((await r.json()).activo).toBe(false);
    expect(P.fallosDe('Café para ver al candidato. Reserva tu fecha.', await P.reglasEstilo(db('markana')))).toEqual([]);
  });
});
