// Paso 8.1 y 8.2 (E2a) contra la base local de Markana: 005_medios.sql, el plan con medios
// simulados, el presupuesto (HU-29 CA2), el respaldo y las referencias. El bucket va en memoria.
// Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { almacenEnMemoria } from '../../src/almacen.ts';
import { duracion } from '../../src/medios/ffmpeg.ts';
import type { GeneradorMedios, PedidoMedio } from '../../src/medios/index.ts';
import { generarMediosDePiezas, type PiezaParaMedios } from '../../src/medios/piezas.ts';
import { planSemanal } from '../../src/plan-semanal.ts';
import { AHORA, IAGrabada, RAIZ, RESPUESTAS_EQUIPO, deps, directorNormal, pieza, plan, poolAdmin, poolWorker, prepararBase } from '../ayuda.ts';

const worker = poolWorker();
const admin = poolAdmin();

beforeAll(() => {
  for (const script of ['scripts/reset-db-local.mjs', 'scripts/cargar-skills.mjs']) {
    const r = spawnSync('node', [script, ...(script.includes('skills') ? ['markana'] : [])], { cwd: RAIZ, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`${script}: ${r.stderr}`);
  }
}, 120_000);
beforeEach(async () => {
  await prepararBase(admin);
  await admin.query(`update medios_config set habilitado = false, respaldo_id = null, limite_mensual_usd = 10,
                       proveedor_id = (select id from proveedores_medios where clave = case medios_config.tipo when 'imagen' then 'vertex_imagen' else 'vertex_veo' end)`);
  await admin.query(`delete from proveedores_medios where clave like 'prueba_%'`);
});
afterAll(async () => {
  await worker.end();
  await admin.end();
});

const filas = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows;

async function nuevaPieza(cambios: Partial<PiezaParaMedios> = {}): Promise<PiezaParaMedios> {
  const [r] = await filas(
    `insert into piezas (cuenta_social_id, formato, idea, texto, programada_para)
     select id, 'imagen', 'Idea', 'Texto', $1::timestamptz + interval '1 day' from cuentas_sociales where red = 'instagram' returning id`,
    [AHORA],
  );
  return {
    id: r.id, formato: 'imagen', combinacion: 'texto_imagen', modo_fuente: 'libro_marca', referencias: [],
    arte: { prompts: [{ prompt: 'Paper cup on a light wooden table, no text, no logo' }] }, guion: {}, ...cambios,
  };
}

async function proveedorDePrueba(clave: string, tipo: 'imagen' | 'video', costo: number) {
  const [r] = await filas(
    `insert into proveedores_medios (clave, nombre, tipo, modelo, costo_unidad_usd) values ($1, $2, $3, 'prueba', $4) returning id`,
    [clave, `Proveedor ${clave}`, tipo, costo],
  );
  return r.id as string;
}

const imagenFalsa = async () => sharp({ create: { width: 1080, height: 1350, channels: 3, background: { r: 230, g: 240, b: 235 } } }).jpeg().toBuffer();

function generadorFalso(costoUsd: number, falla = false): GeneradorMedios & { pedidos: PedidoMedio[] } {
  const pedidos: PedidoMedio[] = [];
  return {
    pedidos,
    async generar(p) {
      pedidos.push(p);
      if (falla) throw new Error('el proveedor no responde');
      return { bytes: await imagenFalsa(), mime: 'image/jpeg', costoUsd };
    },
  };
}

describe('005_medios.sql', () => {
  it('trae los 8 proveedores, el interruptor apagado en Vertex y las reglas de CLAUDE.md', async () => {
    expect((await filas('select clave from proveedores_medios order by clave')).map((r) => r.clave)).toEqual([
      'flux', 'kling_imagen', 'kling_video', 'runway', 'simulado_imagen', 'simulado_video', 'vertex_imagen', 'vertex_veo',
    ]);
    expect(await filas(`select m.tipo, p.clave, m.habilitado from medios_config m join proveedores_medios p on p.id = m.proveedor_id order by m.tipo`))
      .toEqual([{ tipo: 'imagen', clave: 'vertex_imagen', habilitado: false }, { tipo: 'video', clave: 'vertex_veo', habilitado: false }]);
    expect((await filas(`select secreto from proveedores_medios where clave = 'flux'`))[0].secreto).toBe('markana-flux-key');
    const reglas = await filas(`select tipo, valor from reglas_estilo where tipo like 'max_%' order by tipo`);
    expect(reglas).toEqual([{ tipo: 'max_emojis', valor: '2' }, { tipo: 'max_exclamaciones', valor: '1' }, { tipo: 'max_hashtags', valor: '3' }]);
  });

  it('usar_proveedor mueve el interruptor y rechaza una clave de otro tipo', async () => {
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    expect((await filas(`select p.clave, m.habilitado from medios_config m join proveedores_medios p on p.id = m.proveedor_id where m.tipo = 'imagen'`))[0])
      .toEqual({ clave: 'flux', habilitado: true });
    await expect(admin.query(`select usar_proveedor('imagen', 'kling_video')`)).rejects.toThrow(/No hay un proveedor activo/);
  });

  it('el worker no puede mover el interruptor; sí registrar lo que genera', async () => {
    await expect(worker.query(`update medios_config set habilitado = true`)).rejects.toThrow(/permission denied/);
    await expect(worker.query(`select count(*) from medios_generados`)).resolves.toBeTruthy();
  });

  it('un límite negativo no se puede guardar (HU-29 CA4)', async () => {
    await expect(admin.query(`update medios_config set limite_mensual_usd = -1`)).rejects.toThrow(/check/);
  });
});

describe('plan con medios simulados (8.1)', () => {
  it('cada pieza texto_imagen sale con su imagen SIMULADO en el bucket, costo cero y etiqueta de IA', async () => {
    const almacen = almacenEnMemoria('markana-local');
    const ia = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
    const r = await planSemanal({ ...deps(worker, ia), almacen, medios: { modo: 'simulado' } });
    expect(r).toMatchObject({ estado: 'ok', piezas: 6, conMedios: 6 });

    const piezas = await filas(`select id, archivo, etiqueta_ia, alerta, modo_fuente from piezas order by programada_para`);
    for (const p of piezas) {
      expect(p.archivo).toMatch(new RegExp(`^medios/2026/12/${p.id}/[0-9a-f-]+\\.jpg$`));
      expect(p).toMatchObject({ etiqueta_ia: true, alerta: null, modo_fuente: 'libro_marca' });
      const meta = await sharp(almacen.archivos.get(p.archivo)!.bytes).metadata();
      expect([meta.width, meta.height]).toEqual([1080, 1350]);
    }
    const medios = await filas(`select p.clave, m.estado, m.costo_usd::float8 as costo, m.tipo from medios_generados m join proveedores_medios p on p.id = m.proveedor_id`);
    expect(medios).toHaveLength(6);
    expect(medios.every((m) => m.clave === 'simulado_imagen' && m.estado === 'ok' && m.costo === 0 && m.tipo === 'imagen')).toBe(true);
  });

  it('un video junta sus escenas en un solo MP4 de 9:16; foto tal cual y solo texto no generan nada', async () => {
    const almacen = almacenEnMemoria();
    const piezas = [
      pieza(0, {
        combinacion: 'texto_video', formato: 'reel',
        arte: { formato: '9:16', prompts: [{ prompt: 'Cold brew poured over ice', movimiento: 'slow zoom in' }, { prompt: 'Hands holding two cups' }] },
        guion: { escenas: [{ n: 1, segundos: 2 }, { n: 2, segundos: 2 }] },
      }),
      pieza(1, { modo_fuente: 'foto_tal_cual' }),
      pieza(2, { combinacion: 'solo_texto', arte: {} }),
      pieza(3),
      pieza(4),
    ];
    const ia = new IAGrabada({ director: directorNormal(plan(piezas)), ...RESPUESTAS_EQUIPO });
    const r = await planSemanal({ ...deps(worker, ia), almacen, medios: { modo: 'simulado' } });
    expect(r).toMatchObject({ estado: 'ok', conMedios: 3 });

    const [video] = await filas(`select id, archivo from piezas where formato = 'reel'`);
    expect(video.archivo).toMatch(/\/video\.mp4$/);
    expect(await duracion(almacen.archivos.get(video.archivo)!.bytes)).toBeCloseTo(4, 0);
    const clips = await filas(`select segundos, formato, prompt from medios_generados where pieza_id = $1 order by creado_en`, [video.id]);
    expect(clips).toEqual([
      { segundos: 2, formato: '9:16', prompt: 'Cold brew poured over ice. Camera: slow zoom in' },
      { segundos: 2, formato: '9:16', prompt: 'Hands holding two cups' },
    ]);
    const sinMedio = await filas(`select archivo, etiqueta_ia from piezas where modo_fuente = 'foto_tal_cual' or texto is not null and archivo is null`);
    expect(sinMedio.length).toBeGreaterThanOrEqual(2);
    expect(sinMedio.every((p) => p.archivo === null && p.etiqueta_ia === false)).toBe(true);
  }, 60_000);

  it('en modo real con el interruptor apagado no genera nada ni deja alerta', async () => {
    const ia = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
    const r = await planSemanal({ ...deps(worker, ia), almacen: almacenEnMemoria(), medios: { modo: 'real' } });
    expect(r).toMatchObject({ estado: 'ok', conMedios: 0 });
    expect(await filas(`select count(*)::int as n from medios_generados`)).toEqual([{ n: 0 }]);
    expect(await filas(`select count(*)::int as n from piezas where archivo is not null or alerta is not null`)).toEqual([{ n: 0 }]);
  });
});

describe('interruptor, presupuesto y respaldo (8.2, HU-29)', () => {
  it('CA1: con FLUX en imagen, la fila de medios_generados queda con FLUX', async () => {
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    const flux = generadorFalso(0.014);
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real', generadores: { flux } } }, [p], 'Markana Café');
    expect(r.estado).toBe('ok');
    expect(await filas(`select p.clave, m.costo_usd::float8 as costo from medios_generados m join proveedores_medios p on p.id = m.proveedor_id`))
      .toEqual([{ clave: 'flux', costo: 0.014 }]);
  });

  it('CA2: con US$4.80 gastados de US$5, un video de US$0.50 no se genera, la pieza queda con alerta y llega el aviso', async () => {
    const id = await proveedorDePrueba('prueba_video', 'video', 0.1);
    await admin.query(`update medios_config set proveedor_id = $1, habilitado = true, limite_mensual_usd = 5 where tipo = 'video'`, [id]);
    const previa = await nuevaPieza();
    await admin.query(`insert into medios_generados (pieza_id, proveedor_id, tipo, prompt, estado, costo_usd, creado_en)
                       values ($1, $2, 'video', 'antes', 'ok', 4.80, $3)`, [previa.id, id, AHORA]);
    const caro = generadorFalso(0.5);
    const p = await nuevaPieza({ combinacion: 'texto_video', guion: { escenas: [{ segundos: 5 }] } });
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real', generadores: { prueba_video: caro } } }, [p], 'Markana Café');
    expect(r.estado).toBe('limite');
    expect(caro.pedidos).toHaveLength(0);
    expect((await filas(`select alerta from piezas where id = $1`, [p.id]))[0].alerta).toBe('Límite de gasto alcanzado');
    expect(await filas(`select tipo, enlace from avisos`)).toEqual([{ tipo: 'limite_gasto', enlace: '/ajustes' }]);
  });

  it('el gasto del mes anterior no cuenta', async () => {
    const id = await proveedorDePrueba('prueba_imagen', 'imagen', 1);
    await admin.query(`update medios_config set proveedor_id = $1, habilitado = true, limite_mensual_usd = 5 where tipo = 'imagen'`, [id]);
    const previa = await nuevaPieza();
    await admin.query(`insert into medios_generados (pieza_id, proveedor_id, tipo, prompt, estado, costo_usd, creado_en)
                       values ($1, $2, 'imagen', 'antes', 'ok', 4.80, '2026-11-30 12:00-05')`, [previa.id, id]);
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real', generadores: { prueba_imagen: generadorFalso(1) } } }, [p], 'Markana Café');
    expect(r.estado).toBe('ok');
  });

  it('si el principal falla dos veces, usa el respaldo', async () => {
    const principal = await proveedorDePrueba('prueba_principal', 'imagen', 0);
    const respaldo = await proveedorDePrueba('prueba_respaldo', 'imagen', 0);
    await admin.query(`update medios_config set proveedor_id = $1, respaldo_id = $2, habilitado = true where tipo = 'imagen'`, [principal, respaldo]);
    const malo = generadorFalso(0, true);
    const bueno = generadorFalso(0);
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas(
      { ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real', generadores: { prueba_principal: malo, prueba_respaldo: bueno } } },
      [p], 'Markana Café',
    );
    expect(r.estado).toBe('ok');
    expect(malo.pedidos).toHaveLength(2);
    expect(bueno.pedidos).toHaveLength(1);
    expect((await filas(`select p.clave, m.estado from medios_generados m join proveedores_medios p on p.id = m.proveedor_id order by m.creado_en`)).map((x) => `${x.clave}:${x.estado}`))
      .toEqual(['prueba_principal:error', 'prueba_principal:error', 'prueba_respaldo:ok']);
  });

  it('un proveedor sin adaptador deja la pieza con alerta y avisa', async () => {
    await admin.query(`select usar_proveedor('imagen', 'vertex_imagen')`);
    const p = await nuevaPieza();
    const [r] = await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen: almacenEnMemoria(), medios: { modo: 'real' } }, [p], 'Markana Café');
    expect(r.estado).toBe('error');
    expect((await filas(`select alerta from piezas where id = $1`, [p.id]))[0].alerta).toMatch(/^No se pudo generar la imagen: .*Vertex AI Imagen.*no está conectado/);
    expect((await filas(`select tipo, enlace from avisos`))[0]).toEqual({ tipo: 'error', enlace: `/pieza/${p.id}` });
  });
});

describe('referencias', () => {
  it('manda la referencia del libro al generador y la registra; las archivadas no se usan', async () => {
    const almacen = almacenEnMemoria();
    await almacen.subir('marca/referencias/vaso.png', await imagenFalsa(), 'image/png');
    const [vaso] = await filas(`insert into referencias_marca (nombre, categoria, archivo) values ('vaso', 'producto', 'marca/referencias/vaso.png') returning id`);
    const [vieja] = await filas(`insert into referencias_marca (nombre, categoria, archivo, activa) values ('vieja', 'producto', 'marca/referencias/vieja.png', false) returning id`);
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    const flux = generadorFalso(0);
    const p = await nuevaPieza({ referencias: [vieja.id, 'ref_03'], arte: { referencias: [vaso.id], prompts: [{ prompt: 'cup' }] } });
    await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'real', generadores: { flux } } }, [p], 'Markana Café');
    expect(flux.pedidos[0].referencia?.ruta).toBe('marca/referencias/vaso.png');
    expect((await filas(`select referencias from medios_generados`))[0].referencias).toEqual([vaso.id]);
  });

  it('con foto_subida, la foto del dueño va primero y queda como foto_base', async () => {
    const almacen = almacenEnMemoria();
    await almacen.subir('marca/referencias/vaso.png', await imagenFalsa(), 'image/png');
    await almacen.subir('subidas/2026/12/foto.jpg', await imagenFalsa(), 'image/jpeg');
    const [vaso] = await filas(`insert into referencias_marca (nombre, categoria, archivo) values ('vaso', 'producto', 'marca/referencias/vaso.png') returning id`);
    const [foto] = await filas(`insert into referencias_marca (nombre, categoria, origen, archivo) values ('mi foto', 'foto', 'subida', 'subidas/2026/12/foto.jpg') returning id`);
    await admin.query(`select usar_proveedor('imagen', 'flux')`);
    const flux = generadorFalso(0);
    const p = await nuevaPieza({ modo_fuente: 'foto_subida', referencias: [vaso.id, foto.id] });
    await generarMediosDePiezas({ ...deps(worker, new IAGrabada({})), almacen, medios: { modo: 'real', generadores: { flux } } }, [p], 'Markana Café');
    expect(flux.pedidos[0].referencia?.ruta).toBe('subidas/2026/12/foto.jpg');
    expect((await filas(`select foto_base from piezas where id = $1`, [p.id]))[0].foto_base).toBe(foto.id);
  });
});
