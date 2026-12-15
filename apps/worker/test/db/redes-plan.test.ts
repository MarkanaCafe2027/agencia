// E3c (D139): las redes del plan semanal. La sugerencia de la base (redes_sugeridas) y el plan
// que solo usa las redes elegidas. Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { planSemanal, redesPorDefecto, redesSugeridas } from '../../src/plan-semanal.ts';
import { AHORA, IAGrabada, RAIZ, RESPUESTAS_EQUIPO, deps, directorNormal, poolAdmin, poolWorker, prepararBase } from '../ayuda.ts';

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

const DIA = 24 * 3600 * 1000;
const haceDias = (n: number) => new Date(AHORA.getTime() - n * DIA);

/** Una pieza ya publicada (o aprobada, si va a mano) hace `dias`, con su alcance y guardados. */
async function publicada(red: string, dias: number, alcance?: number, guardados = 0) {
  const fecha = haceDias(dias);
  const { rows } = await admin.query(
    `insert into piezas (cuenta_social_id, formato, estado, programada_para, publicada_en, texto)
     select id, 'post', $2, $3, $4, 'Reserva tu fecha.' from cuentas_sociales where red = $1 returning id`,
    [red, red === 'linkedin' ? 'aprobada' : 'publicada', fecha, red === 'linkedin' ? null : fecha],
  );
  if (alcance !== undefined) {
    await admin.query(`insert into metricas (pieza_id, fecha, alcance, guardados) values ($1, $2, $3, $4)`, [
      rows[0].id,
      fecha.toISOString().slice(0, 10),
      alcance,
      guardados,
    ]);
  }
}

const sugerencia = async () =>
  Object.fromEntries((await redesSugeridas(worker, AHORA)).map((f) => [f.red, { sugerida: f.sugerida, motivo: f.motivo }]));

describe('E3c · sugerencia de redes', () => {
  it('sin métricas: Instagram y Facebook, y LinkedIn porque todavía no tiene piezas', async () => {
    expect(await sugerencia()).toEqual({
      instagram: { sugerida: true, motivo: 'Todavía no hay métricas: empezamos por Instagram y Facebook.' },
      facebook: { sugerida: true, motivo: 'Todavía no hay métricas: empezamos por Instagram y Facebook.' },
      linkedin: { sugerida: true, motivo: 'Va a mano: se sugiere cada 2 semanas y todavía no tiene piezas.' },
    });
  });

  it('LinkedIn va cada 2 semanas: con una pieza de hace 5 días, no; con una de hace 15, sí', async () => {
    await publicada('linkedin', 5);
    expect((await sugerencia()).linkedin).toEqual({ sugerida: false, motivo: 'Va a mano: la última fue hace 5 días; vuelve a tocar en 9 días.' });
    await admin.query('truncate piezas cascade');
    await publicada('linkedin', 15);
    expect((await sugerencia()).linkedin).toEqual({ sugerida: true, motivo: 'Va a mano: se sugiere cada 2 semanas y la última fue hace 15 días.' });
  });

  it('con métricas: la que rinde poco no se sugiere; la que lleva 10 días o más sin publicar, sí', async () => {
    await publicada('instagram', 2, 1200, 40);
    await publicada('instagram', 4, 800, 20);
    await publicada('facebook', 3, 150, 1);
    let s = await sugerencia();
    expect(s.instagram).toEqual({ sugerida: true, motivo: 'En 4 semanas: alcance promedio de 1000 y 30 guardados por pieza.' });
    expect(s.facebook).toEqual({ sugerida: false, motivo: 'Rinde menos: alcance promedio de 150 frente a 1000 en Instagram.' });

    await admin.query(`delete from metricas where pieza_id in (select p.id from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id where c.red = 'facebook')`);
    await admin.query(`delete from piezas where cuenta_social_id = (select id from cuentas_sociales where red = 'facebook')`);
    await publicada('facebook', 12, 150, 1);
    s = await sugerencia();
    expect(s.facebook).toEqual({ sugerida: true, motivo: '12 días sin publicar.' });
  });

  it('sin ninguna sugerida, el plan usa todas las activas', () => {
    const f = (red: string, sugerida: boolean) => ({ red, handle: '@x', publica_auto: true, sugerida, motivo: '' });
    expect(redesPorDefecto([f('instagram', true), f('facebook', false)])).toEqual(['instagram']);
    expect(redesPorDefecto([f('instagram', false), f('facebook', false)])).toEqual(['instagram', 'facebook']);
  });
});

describe('E3c · el plan usa solo las redes elegidas', () => {
  it('con EJECUCION_ID y solo Instagram: el Director solo ve Instagram y lo demás se descarta', async () => {
    const { rows } = await admin.query(
      `insert into ejecuciones (tipo, estado, redes) values ('plan_semanal', 'en_curso', '{instagram}') returning id`,
    );
    const ia = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
    const r = await planSemanal(deps(worker, ia, { EJECUCION_ID: rows[0].id }));
    expect(r).toMatchObject({ estado: 'ok', piezas: 3 });
    if (r.estado !== 'ok') return;
    expect(r.descartadas).toContain('«Idea 2: café para tu reunión de fin de año»: la red facebook no está entre las elegidas para este plan');

    const { rows: redes } = await admin.query(
      `select distinct c.red from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id`,
    );
    expect(redes).toEqual([{ red: 'instagram' }]);

    const primero = ia.llamadasDe('director')[0];
    expect(primero.sistema).toContain('instagram @markana_cafe: se publica sola');
    expect(primero.sistema).not.toContain('facebook Markana Café');
    const pedido = primero.mensajes.map((m) => m.contenido).join('\n');
    expect(pedido).toContain('Esta semana solo para estas redes: instagram (sugerida: Todavía no hay métricas');
  });

  it('el plan automático (sin EJECUCION_ID) guarda las redes sugeridas en la ejecución', async () => {
    await publicada('linkedin', 5);
    const ia = new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO });
    const r = await planSemanal(deps(worker, ia));
    expect(r.estado).toBe('ok');
    const { rows } = await admin.query(`select redes from ejecuciones`);
    expect(rows).toEqual([{ redes: ['instagram', 'facebook'] }]);
  });

  it('una ejecución del panel sin redes usa las sugeridas y las guarda', async () => {
    const { rows } = await admin.query(`insert into ejecuciones (tipo, estado) values ('plan_semanal', 'en_curso') returning id`);
    const r = await planSemanal(deps(worker, new IAGrabada({ director: directorNormal(), ...RESPUESTAS_EQUIPO }), { EJECUCION_ID: rows[0].id }));
    expect(r.estado).toBe('ok');
    expect((await admin.query(`select redes from ejecuciones`)).rows[0].redes).toEqual(['instagram', 'facebook', 'linkedin']);
  });

  it('si ninguna red elegida tiene cuenta activa, falla antes de gastar en modelos', async () => {
    await admin.query(`update cuentas_sociales set activa = false where red = 'instagram'`);
    const { rows } = await admin.query(
      `insert into ejecuciones (tipo, estado, redes) values ('plan_semanal', 'en_curso', '{instagram}') returning id`,
    );
    const ia = new IAGrabada({});
    const r = await planSemanal(deps(worker, ia, { EJECUCION_ID: rows[0].id }));
    expect(r).toMatchObject({ estado: 'error', motivo: 'Ninguna de las redes elegidas (instagram) tiene cuenta activa.' });
    expect(ia.pedidos).toHaveLength(0);
  });
});
