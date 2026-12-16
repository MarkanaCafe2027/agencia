// HU-04 · CA1 a CA6, contra la base local de Markana y con respuestas de modelo grabadas.
// Necesita: docker compose up -d db (lo demás lo prepara la prueba).

import { spawnSync } from 'node:child_process';
import { revisarTexto, REGLAS_INICIALES } from '@agencia/estilo';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cargarAgentes, cargarValores } from '../../src/config.ts';
import { almacenEnMemoria } from '../../src/almacen.ts';
import { planSemanal } from '../../src/plan-semanal.ts';
import {
  AHORA, HOY, IAGrabada, RAIZ, RESPUESTAS_EQUIPO, REVISION_OK, deps, equipoPlan, llamar, numeroDePieza, pieza, plan,
  poolAdmin, poolWorker, prepararBase, esqueleto,
} from '../ayuda.ts';
import type { PedidoIA } from '../../src/ia.ts';
import { TOPE_TOKENS_PIEZA } from '../../src/plan-por-piezas.ts';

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
    const ia = new IAGrabada({ ...equipoPlan() });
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
    const equipo = equipoPlan();
    const ia = new IAGrabada({ ...equipo, copywriter: [new Error('503'), new Error('503'), ...equipo.copywriter] });
    const r = await planSemanal(deps(worker, ia));
    expect(r).toMatchObject({ estado: 'ok', piezas: 6 });

    // La primera pieza usa el respaldo; las siguientes vuelven al principal.
    const modelos = ia.llamadasDe('copywriter').map((p) => p.modelo.modelId);
    expect(modelos.slice(0, 4)).toEqual(['claude-haiku-5.5', 'claude-haiku-5.5', 'qwen4-max', 'claude-haiku-5.5']);

    const { rows } = await admin.query(
      `select p.estado, p.uso_respaldo, m.model_id, p.error from pasos_ejecucion p
       join agentes a on a.id = p.agente_id join modelos_ia m on m.id = p.modelo_id
       where a.clave = 'copywriter' and p.uso_respaldo`,
    );
    // D159: el paso sale ok, pero guarda por qué falló el principal.
    expect(rows).toEqual([
      {
        estado: 'ok',
        uso_respaldo: true,
        model_id: 'qwen4-max',
        error: 'El principal falló: claude-haiku-5.5 (intento 1): 503 | claude-haiku-5.5 (intento 2): 503',
      },
    ]);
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
    const ia = new IAGrabada({ ...equipoPlan() });
    const r = await planSemanal(deps(worker, ia));
    expect(r.estado).toBe('omitida');
    expect(ia.pedidos).toHaveLength(0);
    expect(await contar('select count(*) as n from ejecuciones')).toBe(1);
    expect(await contar('select count(*) as n from piezas')).toBe(0);
  });

  it('CA4: dos lanzamientos a la vez crean una sola ejecución', async () => {
    const crear = () => planSemanal(deps(worker, new IAGrabada({ ...equipoPlan() })));
    const resultados = await Promise.all([crear(), crear()]);
    expect(resultados.map((r) => r.estado).sort()).toEqual(['ok', 'omitida']);
    expect(await contar('select count(*) as n from ejecuciones')).toBe(1);
  });

  it('HU-05: con EJECUCION_ID usa la ejecución que creó el panel, sin crear otra', async () => {
    const { rows } = await admin.query(
      `insert into ejecuciones (tipo, estado) values ('plan_semanal', 'en_curso') returning id`,
    );
    const ia = new IAGrabada({ ...equipoPlan() });
    const r = await planSemanal(deps(worker, ia, { EJECUCION_ID: rows[0].id }));
    expect(r).toMatchObject({ estado: 'ok', ejecucionId: rows[0].id });
    expect(await contar('select count(*) as n from ejecuciones')).toBe(1);
  });

  it('D167: el Director recibe el comentario que el dueño escribió al generar el plan', async () => {
    const { rows } = await admin.query(
      `insert into ejecuciones (tipo, estado, comentario) values ('plan_semanal', 'en_curso', 'Quiero mover los baby showers de enero.') returning id`,
    );
    const ia = new IAGrabada({ ...equipoPlan() });
    const r = await planSemanal(deps(worker, ia, { EJECUCION_ID: rows[0].id }));
    expect(r.estado).toBe('ok');
    const pedido = ia.llamadasDe('director')[0].mensajes[0].contenido;
    expect(pedido).toContain('El dueño escribió lo que espera de este plan: «Quiero mover los baby showers de enero.»');
  });

  it('una ejecución en curso de hace más de 100 minutos se da por caída y no bloquea (D160)', async () => {
    await admin.query(
      `insert into ejecuciones (tipo, estado, iniciada_en) values ('plan_semanal', 'en_curso', now() - interval '2 hours')`,
    );
    const r = await planSemanal(deps(worker, new IAGrabada({ ...equipoPlan() })));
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
    const equipo = equipoPlan(plan(malas));
    const porPieza = equipo.copywriter[0] as (p: PedidoIA) => string;
    const ia = new IAGrabada({
      ...equipo,
      copywriter: [
        (p) => {
          const pedido = p.mensajes[0].contenido;
          if (/Pieza \d+ de/.test(pedido)) return porPieza(p); // etapa 2: el texto de la pieza
          return pedido.includes('¡Hola!')
            ? JSON.stringify({ texto: '¡Hola! Reserva tu fecha.', hashtags: ['#MarkanaCafe'] })
            : JSON.stringify({ texto: 'Sumérgete otra vez.', hashtags: [] });
        },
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
    const ia = new IAGrabada({ ...equipoPlan() });
    await planSemanal(deps(worker, ia));
    // Cada llamada grabada usa 1000 tokens de entrada y 500 de salida a US$0,5 y US$2 por millón.
    const { rows } = await admin.query(`select count(*)::int as pasos, sum(costo_usd)::float as total from pasos_ejecucion`);
    expect(rows[0].pasos).toBe(ia.pedidos.length);
    expect(rows[0].total).toBeCloseTo(ia.pedidos.length * 0.0015, 5);
  });

  it('D158: cada agente habla con OpenCode en su propia sesión de esta ejecución', async () => {
    const ia = new IAGrabada({ ...equipoPlan() });
    const r = await planSemanal(deps(worker, ia));
    if (r.estado !== 'ok') throw new Error('el plan no terminó bien');
    const id = r.ejecucionId.replace(/-/g, '');
    for (const p of ia.pedidos) expect(p.sesion).toBe(`ses_${id}_${p.agente}`);
    // Los 4 turnos del Director comparten sesión; cada especialista tiene la suya.
    expect(new Set(ia.pedidos.map((p) => p.sesion)).size).toBe(new Set(ia.pedidos.map((p) => p.agente)).size);
  });

  it('cada paso queda en ok con modelo, tokens y duración', async () => {
    await planSemanal(deps(worker, new IAGrabada({ ...equipoPlan() })));
    const { rows } = await admin.query(`select estado, tokens_entrada, tokens_salida, duracion_ms from pasos_ejecucion`);
    // J1: 3 turnos del Director (esqueleto) + 6 revisiones, Investigador, Estratega,
    // 6 veces el Copywriter y 5 el Director de arte (la pieza solo texto no lleva arte).
    expect(rows.length).toBe(22);
    for (const p of rows) expect(p).toMatchObject({ estado: 'ok', tokens_entrada: 1000, tokens_salida: 500 });
  });

  it('sin cuentas sociales activas, falla antes de gastar en modelos', async () => {
    await admin.query('update cuentas_sociales set activa = false');
    const ia = new IAGrabada({ ...equipoPlan() });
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

describe('HU-07 · combinación, red, motivo y contexto', () => {
  it('CA1: cada pieza guarda combinación, red, motivo, contexto, objetivo y redes extra', async () => {
    const piezas = [0, 1, 2, 3, 4, 5].map((n) => pieza(n));
    piezas[0] = pieza(0, { redes_extra: [{ red: 'facebook', formato: 'imagen', texto: 'Para tu reunión en casa. Reserva tu fecha.' }] });
    const ia = new IAGrabada({ ...equipoPlan(plan(piezas)) });
    expect(await planSemanal(deps(worker, ia))).toMatchObject({ estado: 'ok', piezas: 6 });
    const { rows } = await admin.query(
      `select p.combinacion, c.red, p.motivo, p.contexto, p.objetivo, p.redes_extra
         from piezas p join cuentas_sociales c on c.id = p.cuenta_social_id order by p.programada_para`,
    );
    for (const p of rows) {
      expect(p.combinacion).toBeTruthy();
      expect(p.red).toBeTruthy();
      expect(p.motivo.length).toBeGreaterThanOrEqual(20);
      expect(p.contexto).toMatchObject({ tipo: 'fecha', referencia: 'Navidad' });
      expect(p.objetivo).toBe('reservas');
    }
    expect(new Set(rows.map((p) => p.combinacion)).size).toBeGreaterThanOrEqual(3);
    expect(rows[0].redes_extra).toEqual([{ red: 'facebook', formato: 'imagen', texto: 'Para tu reunión en casa. Reserva tu fecha.' }]);
  });

  it('CA4: un solo_video sin escenas vuelve una vez al Productor de video; si lo corrige se guarda', async () => {
    const sinVideo = pieza(2, { combinacion: 'solo_video', formato: 'reel', arte: {}, idea: 'video sin escenas' });
    const equipo = equipoPlan(plan([0, 1, 3, 4, 5].map((n) => pieza(n)).concat([sinVideo])));
    const arteDe = equipo.director_arte[0] as (p: PedidoIA) => string;
    const ia = new IAGrabada({
      ...equipo,
      productor_video: [
        JSON.stringify({ duracion_s: 12 }),
        JSON.stringify({ duracion_s: 12, escenas: [{ n: 1, segundos: 6, visual: 'Manos sirviendo un frappé en el jardín' }] }),
      ],
      director_arte: [
        (p) => (numeroDePieza(p) === 6 ? JSON.stringify({ prompts: [{ escena: 1, prompt: 'Hands pouring a frappe in a garden, no text, no logo' }] }) : arteDe(p)),
      ],
    });
    // Con el video encendido (simulado), para que la pieza de video entre al plan.
    expect(await planSemanal({ ...deps(worker, ia), almacen: almacenEnMemoria(), medios: { modo: 'simulado' } })).toMatchObject({ estado: 'ok', piezas: 6 });
    const pedidos = ia.llamadasDe('productor_video');
    expect(pedidos).toHaveLength(2);
    expect(pedidos[1].mensajes.at(-1)!.contenido).toContain('faltan las escenas');
    const { rows } = await admin.query(`select combinacion, guion_video from piezas where idea = 'video sin escenas'`);
    expect(rows).toHaveLength(1);
    expect(rows[0].combinacion).toBe('solo_video');
    expect(rows[0].guion_video).toContain('Manos sirviendo');
  }, 60_000);

  it('CA4: si la ficha o el especialista no se arreglan, la pieza no se guarda y queda el motivo', async () => {
    const piezas = [0, 1, 3, 4, 5].map((n) => pieza(n)).concat([
      pieza(2, { combinacion: 'solo_video', formato: 'reel', arte: {}, idea: 'video sin escenas' }),
      pieza(0, { motivo: 'Porque sí.', idea: 'motivo corto' }),
    ]);
    const ia = new IAGrabada({ ...equipoPlan(plan(piezas)) });
    const r = await planSemanal({ ...deps(worker, ia), almacen: almacenEnMemoria(), medios: { modo: 'simulado' } });
    expect(r).toMatchObject({ estado: 'ok', piezas: 5 });
    expect(ia.llamadasDe('estratega')).toHaveLength(2); // la del Director y la de la ficha con motivo corto
    expect(ia.llamadasDe('productor_video')).toHaveLength(2); // su entrega y una corrección
    const descartadas = r.estado === 'ok' ? r.descartadas.join(' ') : '';
    expect(descartadas).toContain('«video sin escenas»: productor_video entregó dos veces algo que no cumple');
    expect(descartadas).toContain('«motivo corto»: El motivo tiene 10 caracteres');
    expect((await admin.query(`select count(*)::int as n from piezas where idea in ('video sin escenas', 'motivo corto')`)).rows[0].n).toBe(0);
  });

  it('CA2: un plan con menos de 3 combinaciones vuelve al Director como inválido', async () => {
    const pobre = plan([0, 1, 2, 4].map((n) => pieza(n)).concat([pieza(3, { combinacion: 'texto_imagen' })]));
    const ia = new IAGrabada({ director: [pobre, pobre] });
    const r = await planSemanal(deps(worker, ia));
    expect(r.estado === 'error' && r.motivo).toContain('mezcla al menos 3 distintas');
  });
});

describe('J1 · plan por piezas (D161)', () => {
  const videoCompleto = () =>
    pieza(2, {
      combinacion: 'texto_video', formato: 'reel', idea: 'video de fin de año',
      arte: { prompts: [{ escena: 1, prompt: 'Hands holding an iced latte in a garden, no text, no logo', movimiento: 'slow push in' }] },
      guion: { duracion_s: 12, escenas: [{ n: 1, segundos: 12, visual: 'Manos con un latte helado en el jardín' }] },
      audio: { modo: 'solo_musica', musica: { prompt: 'warm acoustic', duracion_s: 12 } },
      montaje: { cierre: { texto: 'Reserva tu fecha' } },
    });

  it('el Director entrega el esqueleto (sin textos) y solo habla con el Investigador y el Estratega', async () => {
    const ia = new IAGrabada({ ...equipoPlan() });
    const r = await planSemanal(deps(worker, ia));
    expect(r).toMatchObject({ estado: 'ok', piezas: 6 });
    const primero = ia.llamadasDe('director')[0];
    expect(primero.sistema).toContain('Especialistas disponibles: investigador, estratega.');
    expect(primero.mensajes[0].contenido).toContain('esqueleto');
    const { rows } = await admin.query(`select esqueleto from ejecuciones`);
    expect(rows[0].esqueleto.piezas).toHaveLength(6);
    expect(rows[0].esqueleto.piezas[0]).not.toHaveProperty('texto');
    expect(rows[0].esqueleto.piezas[0].encargo).toContain('café hecho al momento');
    const orden = (await admin.query(`select orden_plan from piezas order by orden_plan`)).rows.map((x) => x.orden_plan);
    expect(orden).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('un video pasa por Copywriter, Productor de video, Director de arte, Productor de audio y Editor de video, en ese orden', async () => {
    const piezas = [0, 1, 3, 4, 5].map((n) => pieza(n)).concat([videoCompleto()]);
    const ia = new IAGrabada({ ...equipoPlan(plan(piezas)) });
    const r = await planSemanal({ ...deps(worker, ia), almacen: almacenEnMemoria(), medios: { modo: 'simulado' } });
    expect(r).toMatchObject({ estado: 'ok', piezas: 6 });
    const dePieza6 = ia.pedidos.filter((p) => /^Pieza 6 de 6/.test(p.mensajes[0].contenido)).map((p) => p.agente);
    expect(dePieza6).toEqual(['copywriter', 'productor_video', 'director_arte', 'productor_audio', 'editor_video']);
    // Cada uno recibe la ficha, el encargo y lo que ya hicieron los anteriores.
    const arte = ia.pedidos.find((p) => p.agente === 'director_arte' && /^Pieza 6 de 6/.test(p.mensajes[0].contenido))!;
    expect(arte.mensajes[0].contenido).toContain('Encargo del Director: Que se note el café hecho al momento');
    expect(arte.mensajes[0].contenido).toContain('- guion: {"escenas":[{"n":1');
    expect(arte.mensajes[0].contenido).toContain('- copy: {"texto"');
    const { rows } = await admin.query(`select guion_video, prompt_imagen from piezas where idea = 'video de fin de año'`);
    expect(JSON.parse(rows[0].guion_video)).toMatchObject({ audio: { modo: 'solo_musica' }, montaje: { cierre: { texto: 'Reserva tu fecha' } } });
    expect(rows[0].prompt_imagen).toContain('slow push in');
  }, 60_000);

  it('una pieza cuyo especialista no responde se descarta y el plan sigue', async () => {
    const equipo = equipoPlan();
    const arteDe = equipo.director_arte[0] as (p: PedidoIA) => string;
    const ia = new IAGrabada({ ...equipo, director_arte: [(p) => (numeroDePieza(p) === 2 ? new Error('503') : arteDe(p))] });
    const r = await planSemanal(deps(worker, ia));
    expect(r).toMatchObject({ estado: 'ok', piezas: 5 });
    expect(r.estado === 'ok' && r.descartadas.join(' ')).toContain('«Idea 2: café para tu reunión de fin de año»: director_arte no respondió');
    expect((await admin.query(`select estado from ejecuciones`)).rows[0].estado).toBe('ok');
    const avisos = (await admin.query(`select tipo, mensaje from avisos order by creado_en`)).rows;
    expect(avisos.map((a) => a.tipo)).toEqual(['plan_listo', 'error']);
    expect(avisos[0].mensaje).toContain('5 piezas por revisar');
  });

  it('si todas las piezas fallan, la ejecución queda en error', async () => {
    const ia = new IAGrabada({ ...equipoPlan(), copywriter: [new Error('503')] });
    const r = await planSemanal(deps(worker, ia));
    expect(r.estado === 'error' && r.motivo).toContain('Ninguna pieza cumplió las reglas');
    expect((await admin.query(`select estado from ejecuciones`)).rows[0].estado).toBe('error');
  });

  it('la revisión del Director pide un cambio; si después aprueba, la pieza queda sin alerta', async () => {
    const equipo = equipoPlan();
    const ia = new IAGrabada({
      ...equipo,
      director: [
        ...(equipo.director as string[]).slice(0, 3),
        (p) => {
          const pedido = p.mensajes[0].contenido;
          if (!pedido.startsWith('Revisión de la pieza 1 de') || pedido.includes('después de tus cambios')) return REVISION_OK;
          return JSON.stringify({ cambios: [{ agente: 'copywriter', instruccion: 'Empieza con la reunión de la oficina.' }], alerta: 'Revisar el arranque' });
        },
      ],
      copywriter: [
        (p) =>
          p.mensajes[0].contenido.includes('pide este cambio')
            ? JSON.stringify({ texto: 'La reunión de la oficina merece un buen café. Reserva tu fecha.', hashtags: ['#MarkanaCafe'] })
            : (equipo.copywriter[0] as (p: PedidoIA) => string)(p),
      ],
    });
    const r = await planSemanal(deps(worker, ia));
    expect(r).toMatchObject({ estado: 'ok', piezas: 6 });
    const cambio = ia.llamadasDe('copywriter').find((p) => p.mensajes[0].contenido.includes('pide este cambio'))!;
    expect(cambio.mensajes[0].contenido).toContain('Empieza con la reunión de la oficina.');
    expect(cambio.mensajes[0].contenido).toContain('Tu entrega anterior: {"texto":"Tu reunión de fin de año');
    expect(ia.llamadasDe('director').filter((p) => p.mensajes[0].contenido.startsWith('Revisión de la pieza 1 de'))).toHaveLength(2);
    const { rows } = await admin.query(`select texto, alerta from piezas where orden_plan = 1`);
    expect(rows[0].texto).toContain('La reunión de la oficina merece un buen café.');
    expect(rows[0].alerta).toBeNull();
  });

  it('si después de la ronda de cambios el Director sigue sin aprobar, la pieza queda con su alerta', async () => {
    const equipo = equipoPlan();
    const pideCambios = JSON.stringify({ cambios: [{ agente: 'director_arte', instruccion: 'Más hielo en el vaso.' }], alerta: 'Revisar el vaso' });
    const ia = new IAGrabada({
      ...equipo,
      director: [...(equipo.director as string[]).slice(0, 3), (p) => (p.mensajes[0].contenido.startsWith('Revisión de la pieza 3 de') ? pideCambios : REVISION_OK)],
    });
    const r = await planSemanal(deps(worker, ia));
    expect(r).toMatchObject({ estado: 'ok', piezas: 6 });
    expect(ia.llamadasDe('director_arte').filter((p) => p.mensajes[0].contenido.includes('Más hielo en el vaso.'))).toHaveLength(1);
    const { rows } = await admin.query(`select alerta from piezas where orden_plan = 3`);
    expect(rows[0].alerta).toContain('Revisar el vaso');
    expect((await admin.query(`select count(*)::int as n from piezas where alerta is not null`)).rows[0].n).toBe(1);
  });

  it('un reintento de Cloud Run reanuda: no vuelve a pedir el esqueleto ni duplica piezas', async () => {
    const primero = await planSemanal(deps(worker, new IAGrabada({ ...equipoPlan() })));
    if (primero.estado !== 'ok') throw new Error('el primer intento no terminó');
    // El primer intento se cayó después de guardar 2 piezas.
    await admin.query(`delete from piezas where orden_plan > 2`);
    await admin.query(`update ejecuciones set estado = 'en_curso', terminada_en = null`);
    await admin.query(`delete from avisos`);
    const costoAntes = Number((await admin.query(`select sum(costo_usd) as n from pasos_ejecucion`)).rows[0].n);

    const ia = new IAGrabada({ ...equipoPlan() });
    const r = await planSemanal(deps(worker, ia, { CLOUD_RUN_TASK_ATTEMPT: '1' }));
    expect(r).toMatchObject({ estado: 'ok', ejecucionId: primero.ejecucionId, piezas: 6 });
    expect(ia.llamadasDe('investigador')).toHaveLength(0);
    expect(ia.llamadasDe('analista')).toHaveLength(0);
    expect(ia.llamadasDe('director').every((p) => p.mensajes[0].contenido.startsWith('Revisión de la pieza'))).toBe(true);
    expect(ia.llamadasDe('copywriter').map(numeroDePieza)).toEqual([3, 4, 5, 6]);
    expect(await contar('select count(*) as n from ejecuciones')).toBe(1);
    const orden = (await admin.query(`select orden_plan from piezas order by orden_plan`)).rows.map((x) => x.orden_plan);
    expect(orden).toEqual([1, 2, 3, 4, 5, 6]);
    const costoDespues = Number((await admin.query(`select sum(costo_usd) as n from pasos_ejecucion`)).rows[0].n);
    expect(costoDespues - costoAntes).toBeCloseTo(ia.pedidos.length * 0.0015, 5);
  });

  it('sin reintento, un plan en curso sigue bloqueando (CA4) aunque tenga esqueleto', async () => {
    await admin.query(`insert into ejecuciones (tipo, estado, esqueleto) values ('plan_semanal', 'en_curso', $1)`, [esqueleto(plan())]);
    const ia = new IAGrabada({ ...equipoPlan() });
    expect((await planSemanal(deps(worker, ia, { CLOUD_RUN_TASK_ATTEMPT: '0' }))).estado).toBe('omitida');
    expect(ia.pedidos).toHaveLength(0);
  });

  it('con EJECUCION_ID y un esqueleto guardado (el panel relanzó), también reanuda', async () => {
    const { rows } = await admin.query(
      `insert into ejecuciones (tipo, estado, esqueleto) values ('plan_semanal', 'en_curso', $1) returning id`,
      [esqueleto(plan())],
    );
    const ia = new IAGrabada({ ...equipoPlan() });
    const r = await planSemanal(deps(worker, ia, { EJECUCION_ID: rows[0].id }));
    expect(r).toMatchObject({ estado: 'ok', piezas: 6 });
    expect(ia.llamadasDe('investigador')).toHaveLength(0);
  });

  it(`ninguna llamada de las piezas pide más de ${TOPE_TOKENS_PIEZA} tokens, aunque el agente tenga más`, async () => {
    const antes = (await admin.query(`select id, max_tokens_salida from agente_config`)).rows;
    await admin.query(`update agente_config set max_tokens_salida = 32000`);
    try {
      const ia = new IAGrabada({ ...equipoPlan() });
      expect(await planSemanal(deps(worker, ia))).toMatchObject({ estado: 'ok', piezas: 6 });
      const esqueletoDirector = (p: PedidoIA) => p.agente === 'director' && p.sistema.includes('Cómo llamas a tu equipo');
      const dePiezas = ia.pedidos.filter((p) => !esqueletoDirector(p) && !['investigador', 'estratega', 'analista'].includes(p.agente));
      expect(dePiezas.length).toBeGreaterThan(10);
      for (const p of dePiezas) expect(p.maxTokens, p.agente).toBeLessThanOrEqual(TOPE_TOKENS_PIEZA);
    } finally {
      await admin.query(
        `update agente_config c set max_tokens_salida = v.m from unnest($1::uuid[], $2::int[]) as v(id, m) where c.id = v.id`,
        [antes.map((a) => a.id), antes.map((a) => a.max_tokens_salida)],
      );
    }
  });

  it('con el video apagado, un esqueleto con video vuelve al Director', async () => {
    const conVideo = plan([0, 1, 3, 4, 5].map((n) => pieza(n)).concat([videoCompleto()]));
    const ia = new IAGrabada({
      ...equipoPlan(plan()),
      director: [esqueleto(conVideo), esqueleto(plan()), REVISION_OK],
    });
    // El video de la base de pruebas está apagado (Ajustes › Medios).
    const r = await planSemanal({ ...deps(worker, ia), medios: { modo: 'real' } });
    expect(r).toMatchObject({ estado: 'ok', piezas: 6 });
    expect(ia.llamadasDe('director')[1].mensajes.at(-1)!.contenido).toContain('el video está apagado');
  });
});
