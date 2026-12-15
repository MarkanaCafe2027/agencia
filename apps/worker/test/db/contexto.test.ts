// F3b (D142): distritos, fechas clave y temas vetados en el worker (HU-16, HU-17 y HU-19).
// Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cargarValores } from '../../src/config.ts';
import { planSemanal } from '../../src/plan-semanal.ts';
import { IAGrabada, RAIZ, RESPUESTAS_EQUIPO, deps, copywriterQueCorrige, correccionesDeEstilo, equipoPlan, pieza, plan, poolAdmin, poolWorker, prepararBase } from '../ayuda.ts';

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
  await admin.query(`delete from fechas_clave where fecha between '2026-12-14' and '2026-12-24'`);
  await admin.query('delete from tendencias');
  await admin.query('delete from distritos_objetivo');
  await admin.query('update temas_vetados set activo = true');
});
afterAll(async () => {
  await worker.end();
  await admin.end();
});

const valores = async () => (await cargarValores(deps(worker, new IAGrabada({})))).valores;

describe('HU-16 · distritos en {{distritos}}', () => {
  it('CA3: sin distritos activos, el Director habla de Lima en general', async () => {
    expect((await valores()).distritos).toBe(
      'Sin distritos activos: habla de Lima en general, sin nombrar distritos (el dueño puede agregarlos en Ajustes › Público).',
    );
  });

  it('CA4: van los activos por prioridad; un distrito inactivo no aparece', async () => {
    await admin.query(
      `insert into distritos_objetivo (nombre, peso, notas, activo) values
         ('Surco', 4, 'Muchas familias jóvenes', true), ('Miraflores', 5, null, true), ('Barranco', 3, null, false)`,
    );
    expect((await valores()).distritos).toBe('- Miraflores · prioridad 5\n- Surco · prioridad 4 · Muchas familias jóvenes');
  });
});

describe('HU-17 · fechas clave', () => {
  it('{{fechas}} trae las de los próximos 14 días con tipo, distrito e idea base', async () => {
    const { rows } = await admin.query(`insert into distritos_objetivo (nombre, peso) values ('Miraflores', 5) returning id`);
    await admin.query(
      `insert into fechas_clave (fecha, nombre, tipo, relevancia, idea_base, distrito_id) values
         ('2026-12-18', 'Feria navideña del parque Kennedy', 'local', 4, 'Café caliente para la feria', $1),
         ('2027-01-10', 'Muy lejos', 'comercial', 5, null, null)`,
      [rows[0].id],
    );
    const fechas = (await valores()).fechas;
    expect(fechas).toContain('- 2026-12-18 · Feria navideña del parque Kennedy · local · relevancia 4 · en Miraflores · Café caliente para la feria');
    expect(fechas).toContain('- 2026-12-25 · Navidad · feriado · relevancia 5');
    expect(fechas).not.toContain('Muy lejos');
  });

  it('una fecha local sin distrito no se puede guardar', async () => {
    await expect(admin.query(`insert into fechas_clave (fecha, nombre, tipo) values ('2027-02-02', 'Sin distrito', 'local')`)).rejects.toThrow(
      /fechas_clave_local_con_distrito/,
    );
  });

  it('CA3: una fecha de relevancia 5 en la semana necesita una pieza con esa fecha en su contexto', async () => {
    await admin.query(`insert into fechas_clave (fecha, nombre, tipo, relevancia) values ('2026-12-17', 'Día del Chocolate Caliente', 'marca', 5)`);
    // Sin la pieza, el plan vuelve al Director como inválido dos veces y falla.
    const sinFecha = plan();
    const ia = new IAGrabada({ director: [sinFecha, sinFecha] });
    const r = await planSemanal(deps(worker, ia));
    expect(r.estado === 'error' && r.motivo).toContain('Día del Chocolate Caliente (2026-12-17)');
    expect(ia.llamadasDe('director')[0].mensajes[0].contenido).toContain(
      'Estas fechas de relevancia 5 necesitan al menos una pieza con la fecha en su contexto: Día del Chocolate Caliente (2026-12-17).',
    );

    // Con una pieza de esa fecha, el plan sale.
    await prepararBase(admin);
    const piezas = [0, 1, 2, 3, 4, 5].map((n) => pieza(n));
    piezas[2] = pieza(2, { contexto: { tipo: 'fecha', referencia: 'Día del chocolate caliente', distritos: [] } });
    const ok = await planSemanal(deps(worker, new IAGrabada({ ...equipoPlan(plan(piezas)) })));
    expect(ok).toMatchObject({ estado: 'ok', piezas: 6 });
  });
});

describe('HU-19 · temas vetados', () => {
  it('CA1: una tendencia sobre elecciones no queda marcada para usar', async () => {
    const { rows } = await worker.query(
      `insert into tendencias (semana, fuente, tema, detalle, usar) values
         ('2026-12-14', 'noticias', 'Debate presidencial', 'Los candidatos se enfrentan el domingo', true),
         ('2026-12-14', 'clima', 'Calor en Lima', null, true)
       returning tema, usar, motivo`,
    );
    expect(rows).toEqual([
      { tema: 'Debate presidencial', usar: false, motivo: 'Toca un tema vetado: política y elecciones.' },
      { tema: 'Calor en Lima', usar: true, motivo: null },
    ]);
  });

  it('CA2: un texto que menciona a un candidato vuelve al Copywriter', async () => {
    const piezas = [0, 1, 2, 3, 4, 5].map((n) => pieza(n));
    piezas[1] = pieza(1, { texto: 'Café para ver al candidato en el debate. Reserva tu fecha.', idea: 'con candidato' });
    const equipo = equipoPlan(plan(piezas));
    const ia = new IAGrabada({
      ...equipo,
      copywriter: copywriterQueCorrige(equipo, () => JSON.stringify({ texto: 'Café para tu reunión de fin de año. Reserva tu fecha.', hashtags: [] })),
    });
    expect(await planSemanal(deps(worker, ia))).toMatchObject({ estado: 'ok', piezas: 6 });
    expect(correccionesDeEstilo(ia)).toHaveLength(1);
    expect(correccionesDeEstilo(ia)[0].mensajes[0].contenido).toContain('Toca un tema vetado (política y elecciones): "candidato".');
    const { rows } = await admin.query(`select texto from piezas where idea = 'con candidato'`);
    expect(rows[0].texto).toContain('Café para tu reunión de fin de año.');
  });

  it('CA3: un tema desactivado deja de ir en {{temas_vetados}} y de revisarse', async () => {
    expect((await valores()).temas_vetados).toContain('política y elecciones');
    await admin.query(`update temas_vetados set activo = false where tema = 'política y elecciones'`);
    const { valores: v, reglas } = await cargarValores(deps(worker, new IAGrabada({})));
    expect(v.temas_vetados).not.toContain('política y elecciones');
    expect(v.temas_vetados).toContain('tragedias, accidentes y fallecimientos');
    expect(reglas.temasVetados!.map((t) => t.tema)).not.toContain('política y elecciones');
  });
});
