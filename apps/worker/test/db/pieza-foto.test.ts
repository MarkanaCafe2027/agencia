// HU-21 (E2d): la tarea pieza_foto contra la base local de Markana. Una foto del dueño tal cual,
// recortada al formato de la red, con el texto del Copywriter y, si la red quedó a criterio de la
// agencia, la red del Estratega. El bucket va en memoria. Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { almacenEnMemoria } from '../../src/almacen.ts';
import { cargarValores } from '../../src/config.ts';
import { piezaConFoto } from '../../src/pieza-foto.ts';
import { AHORA, IAGrabada, RAIZ, deps, poolAdmin, poolWorker, prepararBase } from '../ayuda.ts';

const worker = poolWorker();
const admin = poolAdmin();
const filas = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows;

beforeAll(() => {
  for (const script of ['scripts/reset-db-local.mjs', 'scripts/cargar-skills.mjs']) {
    const r = spawnSync('node', [script, ...(script.includes('skills') ? ['markana'] : [])], { cwd: RAIZ, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`${script}: ${r.stderr}`);
  }
}, 120_000);
beforeEach(async () => {
  await prepararBase(admin);
  await admin.query(`delete from medios_generados`);
  await admin.query(`delete from referencias_marca`);
});
afterAll(async () => {
  await worker.end();
  await admin.end();
});

const COPY = JSON.stringify({ texto: 'Así llegan los frappés a tu evento. Reserva tu fecha.', hashtags: ['#MarkanaCafe', '#CoffeeCart'] });
const MANANA_8 = '2026-12-15T13:00:00.000Z'; // 8:00 en Lima, el día después de AHORA

async function fotoSubida(nota: string | null = 'frappés en el jardín', activa = true) {
  const almacen = almacenEnMemoria();
  const foto = await sharp({ create: { width: 2000, height: 1500, channels: 3, background: { r: 230, g: 240, b: 235 } } }).jpeg().toBuffer();
  await almacen.subir('subidas/2026/12/foto.jpg', foto, 'image/jpeg');
  const [ref] = await filas(
    `insert into referencias_marca (nombre, categoria, origen, archivo, nota, activa) values ('foto', 'foto', 'subida', 'subidas/2026/12/foto.jpg', $1, $2) returning id`,
    [nota, activa],
  );
  return { almacen, id: ref.id as string };
}

describe('HU-21 · pieza_foto', () => {
  it('CA1 y CA2: con la red elegida crea una pieza en borrador con la foto recortada y un texto nuevo, sin IA de imagen', async () => {
    const { almacen, id } = await fotoSubida();
    const ia = new IAGrabada({ copywriter: [COPY] });
    const r = await piezaConFoto({ ...deps(worker, ia, { REFERENCIA_ID: id, PROGRAMADA_PARA: MANANA_8, RED: 'facebook' }), almacen });
    expect(r.estado).toBe('ok');
    if (r.estado !== 'ok') return;
    const [p] = await filas(
      `select p.estado, p.formato, p.texto, p.modo_fuente, p.foto_base, p.referencias, p.etiqueta_ia, p.archivo, p.alerta, p.programada_para, c.red
         from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id where p.id = $1`,
      [r.piezaId],
    );
    expect(p).toMatchObject({
      estado: 'borrador', formato: 'imagen', red: 'facebook', modo_fuente: 'foto_tal_cual', foto_base: id, referencias: [id],
      etiqueta_ia: false, alerta: null, archivo: `piezas/2026/12/${r.piezaId}.jpg`,
    });
    expect(p.texto).toBe('Así llegan los frappés a tu evento. Reserva tu fecha.\n\n#MarkanaCafe #CoffeeCart');
    expect(p.programada_para.toISOString()).toBe(MANANA_8);
    // Recortada al 4:5 de Facebook, centrada.
    const meta = await sharp(almacen.archivos.get(p.archivo)!.bytes).metadata();
    expect([meta.width, meta.height]).toEqual([1080, 1350]);
    // CA2: ninguna fila en medios_generados; solo habló el Copywriter, con la nota del dueño.
    expect(await filas(`select count(*)::int as n from medios_generados`)).toEqual([{ n: 0 }]);
    expect(ia.pedidos.map((x) => x.agente)).toEqual(['copywriter']);
    expect(JSON.stringify(ia.llamadasDe('copywriter')[0])).toContain('frappés en el jardín');
    expect(await filas(`select tipo, estado from ejecuciones where id = $1`, [r.ejecucionId])).toEqual([{ tipo: 'pieza_foto', estado: 'ok' }]);
    expect(await filas(`select tipo, enlace from avisos`)).toEqual([{ tipo: 'pieza_lista', enlace: `/pieza/${r.piezaId}` }]);
  });

  it('sin red, el Estratega la elige entre las que tienen cuenta activa', async () => {
    const { almacen, id } = await fotoSubida();
    const ia = new IAGrabada({ estratega: [JSON.stringify({ red: 'linkedin', motivo: 'empresas' })], copywriter: [COPY] });
    const r = await piezaConFoto({ ...deps(worker, ia, { REFERENCIA_ID: id, PROGRAMADA_PARA: MANANA_8, RED: '' }), almacen });
    expect(r.estado).toBe('ok');
    if (r.estado !== 'ok') return;
    const [p] = await filas(`select p.formato, p.archivo, c.red from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id where p.id = $1`, [r.piezaId]);
    expect(p).toMatchObject({ red: 'linkedin', formato: 'post' });
    const meta = await sharp(almacen.archivos.get(p.archivo)!.bytes).metadata();
    expect([meta.width, meta.height]).toEqual([1200, 1200]);
    const estratega = JSON.stringify(ia.llamadasDe('estratega')[0]);
    expect(estratega).toContain('facebook, instagram, linkedin');
  });

  it('si el Estratega propone una red sin cuenta, queda Instagram', async () => {
    const { almacen, id } = await fotoSubida();
    const ia = new IAGrabada({ estratega: [JSON.stringify({ red: 'tiktok' })], copywriter: [COPY] });
    const r = await piezaConFoto({ ...deps(worker, ia, { REFERENCIA_ID: id, PROGRAMADA_PARA: MANANA_8 }), almacen });
    expect(r.estado).toBe('ok');
    if (r.estado !== 'ok') return;
    expect((await filas(`select c.red from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id where p.id = $1`, [r.piezaId]))[0].red).toBe('instagram');
  });

  it('un texto que rompe el estilo se corrige; si sigue mal, la pieza queda con alerta', async () => {
    const { almacen, id } = await fotoSubida();
    const malo = JSON.stringify({ texto: '¡¡Descubre nuestros frappés!! Reserva tu fecha.', hashtags: ['#MarkanaCafe'] });
    const ia = new IAGrabada({ copywriter: [malo, malo] });
    const r = await piezaConFoto({ ...deps(worker, ia, { REFERENCIA_ID: id, PROGRAMADA_PARA: MANANA_8, RED: 'instagram' }), almacen });
    expect(r.estado).toBe('ok');
    if (r.estado !== 'ok') return;
    const [p] = await filas(`select alerta from piezas where id = $1`, [r.piezaId]);
    expect(p.alerta).toMatch(/^Revisa el texto: /);
    expect(ia.llamadasDe('copywriter').length).toBeGreaterThanOrEqual(2);
  });

  it('falla con aviso si la foto está archivada, la fecha ya pasó o la red no tiene cuenta', async () => {
    const archivada = await fotoSubida(null, false);
    const casos: [Record<string, string>, RegExp][] = [
      [{ REFERENCIA_ID: archivada.id, PROGRAMADA_PARA: MANANA_8 }, /archivada/],
      [{ REFERENCIA_ID: archivada.id, PROGRAMADA_PARA: '2026-12-13T13:00:00Z' }, /ya pasó/],
      [{ REFERENCIA_ID: 'x', PROGRAMADA_PARA: MANANA_8 }, /REFERENCIA_ID/],
    ];
    for (const [variables, motivo] of casos) {
      const r = await piezaConFoto({ ...deps(worker, new IAGrabada({}), variables), almacen: archivada.almacen });
      expect(r.estado).toBe('error');
      expect(r.estado === 'error' && r.motivo).toMatch(motivo);
    }
    const activa = await fotoSubida();
    const r = await piezaConFoto({ ...deps(worker, new IAGrabada({}), { REFERENCIA_ID: activa.id, PROGRAMADA_PARA: MANANA_8, RED: 'whatsapp' }), almacen: activa.almacen });
    expect(r.estado === 'error' && r.motivo).toMatch(/whatsapp no tiene una cuenta activa/);
    expect(await filas(`select count(*)::int as n from piezas`)).toEqual([{ n: 0 }]);
    const avisos = await filas(`select tipo, enlace from avisos order by creado_en`);
    expect(avisos.every((a) => a.tipo === 'error' && a.enlace.startsWith('/registro?ejecucion='))).toBe(true);
  });
});

describe('HU-20 CA4 y HU-22 CA2: lo que recibe el Director', () => {
  it('la foto subida va con su nota en {{referencias_marca}}; la archivada no', async () => {
    await filas(
      `insert into referencias_marca (nombre, categoria, origen, archivo, nota, activa) values
         ('vaso de temporada', 'foto', 'subida', 'subidas/2026/12/a.jpg', 'nuevo vaso de temporada', true),
         ('vaso viejo', 'producto', 'libro_marca', 'marca/referencias/viejo.png', null, false)`,
    );
    const { valores } = await cargarValores(deps(worker, new IAGrabada({})));
    const texto = String(valores.referencias_marca);
    expect(texto).toContain('vaso de temporada');
    expect(texto).toContain('nuevo vaso de temporada');
    expect(texto).toContain('subida');
    expect(texto).not.toContain('vaso viejo');
  });
});

