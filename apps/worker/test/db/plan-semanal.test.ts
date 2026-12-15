// HU-04 · CA1 a CA6, contra la base local de Markana y con respuestas de modelo grabadas.
// Necesita: docker compose up -d db (lo demás lo prepara la prueba).

import { spawnSync } from 'node:child_process';
import { revisarTexto, REGLAS_INICIALES } from '@agencia/estilo';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cargarAgentes, cargarValores } from '../../src/config.ts';
import { planSemanal } from '../../src/plan-semanal.ts';
import {
  AHORA, HOY, IAGrabada, RAIZ, RESPUESTAS_EQUIPO, deps, directorNormal, pieza, plan, poolAdmin, poolWorker, prepararBase,
} from '../ayuda.ts';

const worker = poolWorker();
const admin = poolAdmin();

beforeAll(() => {
  for (const script of ['scripts/reset-db-local.mjs', 'scripts/cargar-skills.mjs']) {
    const r = spawnSync('node', [script, ...(script.includes('skills') ? ['markana'] : [])], { cwd: RAIZ, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`${script}: ${r.stderr}`);
  }
}, 120_000);
beforeEach(() => prepararBase(admin));
afterAll(async () => {
  await worker.end();
  await admin.end();
});

const contar = async (sql: string, params: unknown[] = []) => Number((await admin.query(sql, params)).rows[0].n);

describe('config', () => {
  it('llena todos los marcadores de los 10 skills', async () => {
    const { valores } = await cargarValores(deps(worker, new IAGrabada({})));
    const agentes = await cargarAgentes(worker, valores);
    expect(agentes.size).toBe(10);
    for (const a of agentes.values()) expect(a.skill, a.clave).not.toMatch(/\{\{/);
    const director = agentes.get('director')!.skill;
    expect(director).toContain('Markana Café');
    expect(director).toContain('«Reserva tu fecha»');
    expect(director).toContain('precios todavía no están definidos');
    expect(director).toContain('instagram @markana_cafe: se publica sola');
  });
});

describe('HU-04 · plan semanal', () => {
  it('CA1: crea una ejecución plan_semanal y entre 5 y 10 piezas en borrador para los 7 días siguientes', async () => {
    const ia = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
    const r = await planSemanal(deps(worker, ia));
    expect(r).toMatchObject({ estado: 'ok', piezas: 6 });

    const { rows: ejecuciones } = await admin.query(`select tipo, estado, terminada_en from ejecuciones`);
    expect(ejecuciones).toHaveLength(1);
    expect(ejecuciones[0]).toMatchObject({ tipo: 'plan_semanal', estado: 'ok' });
    expect(ejecuciones[0].terminada_en).not.toBeNull();

    const { rows: piezas } = await admin.query(
      `select estado, programada_para, to_char(programada_para at time zone 'America/Lima', 'YYYY-MM-DD HH24:MI') as lima
       from piezas order by programada_para`,
    );
    expect(piezas.length).toBeGreaterThanOrEqual(5);
    expect(piezas.length).toBeLessThanOrEqual(10);
    const hasta = new Date(AHORA.getTime() + 8 * 24 * 3600 * 1000);
    for (const p of piezas) {
      expect(p.estado).toBe('borrador');
      expect(p.programada_para.getTime()).toBeGreaterThan(AHORA.getTime());
      expect(p.programada_para.getTime()).toBeLessThan(hasta.getTime());
    }
    expect(piezas[0].lima).toBe('2026-12-15 12:30'); // hora de Lima

    const { rows: avisos } = await admin.query(`select tipo, mensaje, enlace from avisos`);
    expect(avisos).toEqual([
      { tipo: 'plan_listo', mensaje: 'Markana Café: tu plan de la semana está listo, 6 piezas por revisar', enlace: '/semana' },
    ]);

    // El Director recibió su skill lleno y el protocolo para llamar a su equipo.
    const primero = ia.llamadasDe('director')[0];
    expect(primero.sistema).toContain('Director de marketing de Markana Café');
    expect(primero.sistema).toContain('"llamar"');
    expect(ia.llamadasDe('investigador')).toHaveLength(1);
  });

  it('CA2: si el modelo principal del Copywriter falla dos veces, usa el respaldo y la ejecución termina ok', async () => {
    const ia = new IAGrabada({
      director: directorNormal(),
      ...RESPUESTAS_EQUIPO,
      copywriter: [new Error('503'), new Error('503'), RESPUESTAS_EQUIPO.copywriter[0]],
    });
    const r = await planSemanal(deps(worker, ia));
    expect(r.estado).toBe('ok');

    const modelos = ia.llamadasDe('copywriter').map((p) => p.modelo.modelId);
    expect(modelos).toEqual(['claude-haiku-5.5', 'claude-haiku-5.5', 'qwen4-max']);

    const { rows } = await admin.query(
      `select p.estado, p.uso_respaldo, m.model_id from pasos_ejecucion p
       join agentes a on a.id = p.agente_id join modelos_ia m on m.id = p.modelo_id
       where a.clave = 'copywriter'`,
    );
    expect(rows).toEqual([{ estado: 'ok', uso_respaldo: true, model_id: 'qwen4-max' }]);
    expect((await admin.query(`select estado from ejecuciones`)).rows[0].estado).toBe('ok');
  });

  it('CA3: si el Director devuelve un JSON inválido dos veces, la ejecución queda en error, sin piezas y con aviso', async () => {
    const ia = new IAGrabada({
      director: ['Aquí va el plan: no es JSON', plan([pieza(0), pieza(1)])],
      ...RESPUESTAS_EQUIPO,
    });
    const r = await planSemanal(deps(worker, ia));
    expect(r.estado).toBe('error');

    expect((await admin.query(`select estado from ejecuciones`)).rows[0].estado).toBe('error');
    expect(await contar('select count(*) as n from piezas')).toBe(0);
    const { rows: avisos } = await admin.query(`select tipo, mensaje from avisos`);
    expect(avisos).toHaveLength(1);
    expect(avisos[0].tipo).toBe('error');
    expect(avisos[0].mensaje).toContain('JSON inválido dos veces');
    expect(avisos[0].mensaje).toContain('al menos 5 piezas');

    // La primera vez el Director recibió el error para corregirlo.
    const segundo = ia.llamadasDe('director')[1];
    expect(segundo.mensajes.at(-1)!.contenido).toContain('no es un JSON válido');
  });

  it('CA4: si ya hay un plan_semanal en curso, la segunda termina sin crear piezas', async () => {
    await admin.query(`insert into ejecuciones (tipo, estado) values ('plan_semanal', 'en_curso')`);
    const ia = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
    const r = await planSemanal(deps(worker, ia));
    expect(r.estado).toBe('omitida');
    expect(ia.pedidos).toHaveLength(0);
    expect(await contar('select count(*) as n from ejecuciones')).toBe(1);
    expect(await contar('select count(*) as n from piezas')).toBe(0);
  });

  it('CA4: dos lanzamientos a la vez crean una sola ejecución', async () => {
    const crear = () => planSemanal(deps(worker, new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO })));
    const resultados = await Promise.all([crear(), crear()]);
    expect(resultados.map((r) => r.estado).sort()).toEqual(['ok', 'omitida']);
    expect(await contar('select count(*) as n from ejecuciones')).toBe(1);
  });

  it('HU-05: con EJECUCION_ID usa la ejecución que creó el panel, sin crear otra', async () => {
    const { rows } = await admin.query(
      `insert into ejecuciones (tipo, estado) values ('plan_semanal', 'en_curso') returning id`,
    );
    const ia = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
    const r = await planSemanal(deps(worker, ia, { EJECUCION_ID: rows[0].id }));
    expect(r).toMatchObject({ estado: 'ok', ejecucionId: rows[0].id });
    expect(await contar('select count(*) as n from ejecuciones')).toBe(1);
  });

  it('una ejecución en curso de hace más de 45 minutos se da por caída y no bloquea', async () => {
    await admin.query(
      `insert into ejecuciones (tipo, estado, iniciada_en) values ('plan_semanal', 'en_curso', now() - interval '2 hours')`,
    );
    const r = await planSemanal(deps(worker, new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO })));
    expect(r.estado).toBe('ok');
    expect(await contar(`select count(*) as n from ejecuciones where estado = 'error'`)).toBe(1);
  });

  it('CA5: cada pieza guardada cumple reglas_estilo; las que no, vuelven al Copywriter', async () => {
    const malas = [
      pieza(0),
      pieza(1, { texto: '¡Hola! ¡Reserva tu fecha!', idea: 'se corrige' }),
      pieza(2, { texto: 'Sumérgete en el mundo de los frappés.', idea: 'no se corrige' }),
      pieza(3),
      pieza(4),
      pieza(5),
    ];
    const ia = new IAGrabada({
      director: directorNormal(plan(malas)),
      ...RESPUESTAS_EQUIPO,
      copywriter: [
        RESPUESTAS_EQUIPO.copywriter[0], // la llamada normal del Director
        (p) =>
          p.mensajes[0].contenido.includes('¡Hola!')
            ? JSON.stringify({ texto: '¡Hola! Reserva tu fecha.', hashtags: ['#MarkanaCafe'] })
            : JSON.stringify({ texto: 'Sumérgete otra vez.', hashtags: [] }),
        JSON.stringify({ texto: 'Sumérgete de nuevo.', hashtags: [] }),
      ],
    });
    const r = await planSemanal(deps(worker, ia));
    expect(r).toMatchObject({ estado: 'ok', piezas: 5 });
    expect(r.estado === 'ok' && r.descartadas[0]).toContain('no se corrige');

    const { rows } = await admin.query(`select idea, texto from piezas`);
    for (const p of rows) expect(revisarTexto(p.texto, [], REGLAS_INICIALES), p.texto).toEqual([]);
    expect(rows.find((p) => p.idea === 'se corrige')!.texto).toContain('¡Hola! Reserva tu fecha.');

    const avisos = (await admin.query(`select tipo, mensaje from avisos order by creado_en`)).rows;
    expect(avisos.map((a) => a.tipo)).toEqual(['plan_listo', 'error']);
    expect(avisos[1].mensaje).toContain('sumérgete');
  });

  it('CA6: la suma de costo_usd de los pasos queda registrada', async () => {
    const ia = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
    await planSemanal(deps(worker, ia));
    // Cada llamada grabada usa 1000 tokens de entrada y 500 de salida a US$0,5 y US$2 por millón.
    const { rows } = await admin.query(`select count(*)::int as pasos, sum(costo_usd)::float as total from pasos_ejecucion`);
    expect(rows[0].pasos).toBe(ia.pedidos.length);
    expect(rows[0].total).toBeCloseTo(ia.pedidos.length * 0.0015, 5);
  });

  it('cada paso queda en ok con modelo, tokens y duración', async () => {
    await planSemanal(deps(worker, new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO })));
    const { rows } = await admin.query(`select estado, tokens_entrada, tokens_salida, duracion_ms from pasos_ejecucion`);
    expect(rows.length).toBe(7); // 4 turnos del Director + 3 especialistas
    for (const p of rows) expect(p).toMatchObject({ estado: 'ok', tokens_entrada: 1000, tokens_salida: 500 });
  });

  it('sin cuentas sociales activas, falla antes de gastar en modelos', async () => {
    await admin.query('update cuentas_sociales set activa = false');
    const ia = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
    const r = await planSemanal(deps(worker, ia));
    expect(r.estado).toBe('error');
    expect(ia.pedidos).toHaveLength(0);
  });

  it('fechas fuera de los 7 días siguientes cuentan como plan inválido', async () => {
    const lejos = plan([0, 1, 2, 3, 4].map((n) => pieza(n, { fecha: '2027-01-30' })));
    const ia = new IAGrabada({ director: [lejos, lejos] });
    const r = await planSemanal(deps(worker, ia));
    expect(r.estado === 'error' && r.motivo).toContain(`fuera de ${HOY}`);
  });
});
