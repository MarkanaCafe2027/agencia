// F4 (D145): el verificador del «Listo cuando» de la Fase F contra la base local, con un escenario
// que cumple y otro vacío. Necesita: docker compose up -d db.

import { spawnSync } from 'node:child_process';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error: módulo .mjs de los scripts, sin tipos
import { CONSULTA_FASE_F, evaluarFaseF } from '../../../../scripts/lib/fase-f.mjs';
import { RAIZ, poolAdmin, prepararBase } from '../ayuda.ts';

const admin = poolAdmin();
const q = async (sql: string, params: unknown[] = []) => (await admin.query(sql, params)).rows;
const leer = async (id = '') => JSON.parse((await q(CONSULTA_FASE_F, [id]))[0].json_build_object);

beforeAll(() => {
  const r = spawnSync('node', ['scripts/reset-db-local.mjs'], { cwd: RAIZ, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
}, 120_000);
beforeEach(async () => {
  await prepararBase(admin);
  await admin.query('truncate tendencias, feedback, preferencias_marca');
  await admin.query('delete from distritos_objetivo');
});
afterAll(() => admin.end());

type R = { ok: boolean; texto: string; manual: boolean };
const fallas = (r: R[]) => r.filter((x) => !x.ok).map((x) => x.texto);

describe('verificar:fase-f', () => {
  it('sin nada, dice qué falta', async () => {
    await admin.query(`delete from fechas_clave where fecha between current_date and current_date + 30`);
    const r = evaluarFaseF(await leer()) as R[];
    expect(fallas(r)).toEqual([
      '9.1 · Hay distritos activos en Ajustes › Público: 0.',
      '9.1 · Hay fechas en los próximos 30 días: 0.',
      '9.2 · Todavía no se han traído tendencias (lanza la tarea tendencias).',
      'No hay ningún plan semanal todavía. Lanza uno y vuelve a correr esto.',
    ]);
  });

  it('con distritos, tendencias, un plan que las cita, alternativas a tiempo y una preferencia: cumple', async () => {
    await q(`insert into distritos_objetivo (nombre, peso) values ('Miraflores', 5)`);
    await q(`insert into fechas_clave (fecha, nombre, tipo) values (current_date + 3, 'Aniversario de Miraflores', 'marca') on conflict do nothing`);
    await q(`insert into preferencias_marca (regla, activa, actualizada_en) values ('Usar menos emojis', true, now() - interval '1 day')`);
    const [plan] = await q(`insert into ejecuciones (tipo, estado, iniciada_en) values ('plan_semanal', 'ok', now()) returning id, (now() at time zone 'America/Lima')::date::text as dia`);
    const lunes = (await q(`select ($1::date + 1 - ((extract(isodow from $1::date + 1)::int + 6) % 7))::date::text as l`, [plan.dia]))[0].l;
    await q(`insert into ejecuciones (tipo, estado, fuentes) values ('tendencias', 'ok', $1)`, [
      JSON.stringify([{ fuente: 'google_trends', estado: 'ok' }, { fuente: 'tiktok', estado: 'fallo' }, { fuente: 'noticias', estado: 'ok' }, { fuente: 'clima', estado: 'ok' }]),
    ]);
    await q(
      `insert into tendencias (semana, fuente, tema, usar) values ($1, 'google_trends', 'Teletón 2026', true), ($1, 'noticias', 'Feriado largo', false), ($1, 'clima', 'Clima en Miraflores', true)`,
      [lunes],
    );
    const [cuenta] = await q(`select id from cuentas_sociales where red = 'instagram'`);
    const motivo = 'Instagram llega a las mamás de 25 a 34 años.';
    const ids: string[] = [];
    for (const [i, [comb, ref]] of ([['texto_imagen', 'Teletón'], ['texto_video', 'Aniversario de Miraflores'], ['solo_texto', 'Navidad']] as const).entries()) {
      ids.push(
        (await q(
          `insert into piezas (ejecucion_id, cuenta_social_id, formato, idea, texto, combinacion, motivo, contexto, programada_para)
           values ($1, $2, 'imagen', $3, 'Reserva tu fecha.', $4, $5, $6, now() + interval '1 day') returning id`,
          [plan.id, cuenta.id, `Idea ${i}`, comb, motivo, JSON.stringify({ tipo: 'tendencia', referencia: ref })],
        ))[0].id,
      );
    }
    const [e] = await q(`insert into ejecuciones (tipo, estado, terminada_en) values ('rehacer', 'ok', now() + interval '4 minutes') returning id`);
    await q(`insert into feedback (pieza_id, ejecucion_id, texto, alternativas, estado) values ($1, $2, 'Muy formal, más cercano y sin voz.', 2, 'listo')`, [ids[0], e.id]);
    for (let i = 0; i < 2; i++) {
      await q(
        `insert into piezas (ejecucion_id, cuenta_social_id, formato, texto, combinacion, motivo, pieza_padre_id, version, vigente) values ($1, $2, 'imagen', 'Alt.', 'texto_imagen', $3, $4, 2, false)`,
        [e.id, cuenta.id, motivo, ids[0]],
      );
    }

    const r = evaluarFaseF(await leer(plan.id)) as R[];
    expect(fallas(r)).toEqual([]);
    const textos = r.map((x) => x.texto).join('\n');
    expect(textos).toContain('sin datos de tiktok (fallo)');
    expect(textos).toContain('Tendencias de al menos 3 fuentes para la semana del plan: 3.');
    expect(textos).toContain('El plan cita fechas o tendencias reales de la semana en 2 pieza(s)');
    expect(textos).toContain('El plan mezcla 3 combinaciones');
    expect(textos).toContain('Pediste 2 alternativas («Muy formal, más cercano y sin voz.») y llegaron 2');
    expect(textos).toContain('Llegaron en 4.0 min');
    expect(textos).toContain('«Usar menos emojis»');
    expect(r.filter((x) => x.manual)).toHaveLength(2);

    // Si las alternativas tardan más de 10 minutos, no cumple.
    await q(`update ejecuciones set terminada_en = now() + interval '12 minutes' where id = $1`, [e.id]);
    expect(fallas(evaluarFaseF(await leer()) as R[])).toEqual([expect.stringContaining('Llegaron en 12.0 min')]);
  });
});
