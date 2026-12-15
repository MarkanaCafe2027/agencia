// Scripts de infra/ (Pasos 11 a 13, D149) con un gcloud y un psql falsos: anotan cada llamada
// y lo que reciben por stdin. Comprueban que crean lo del plan, que al repetirlos no vuelven a
// crear nada y que ninguna clave viaja como argumento.

import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const RAIZ = join(import.meta.dirname, '..');
const INFRA = join(RAIZ, 'infra');
const SCRIPTS = readdirSync(INFRA).filter((f) => f.endsWith('.sh'));

// gcloud falso: cada llamada es una línea en $REGISTRO; lo que llega por stdin a
// --data-file=- va a $REGISTRO.stdin. Un `describe` (o lectura) responde «existe» si sus
// argumentos coinciden con la expresión $EXISTEN.
const GCLOUD = `#!/usr/bin/env bash
args="$*"
echo "$args" >> "$REGISTRO"
if [[ "$args" == *"--data-file=-"* ]]; then cat >> "$REGISTRO.stdin"; echo >> "$REGISTRO.stdin"; fi
case "$args" in
  *"projects describe"*) echo 123456; exit 0 ;;
  *"secrets get-iam-policy"*) echo "serviceAccount:sa-worker-markana@p.iam.gserviceaccount.com"; exit 0 ;;
  *"run services describe"*) echo "https://panel-x.a.run.app"; exit 0 ;;
esac
if [[ "$args" =~ (describe|get-iam-policy) ]]; then
  if [ -n "$EXISTEN" ] && [[ "$args" =~ $EXISTEN ]]; then exit 0; fi
  exit 1
fi
exit 0
`;

// psql falso: anota sus argumentos y el SQL; a las consultas de control responde vacío.
const PSQL = `#!/usr/bin/env bash
echo "$*" >> "$REGISTRO.psql"
sql="$(cat)"
printf '%s\\n----\\n' "$sql" >> "$REGISTRO.sql"
`;

let dir: string;
let bin: string;
let proxy: Server;
let puerto = 0;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), 'infra-'));
  bin = join(dir, 'bin');
  spawnSync('mkdir', ['-p', bin]);
  for (const [n, c] of [['gcloud', GCLOUD], ['psql', PSQL]] as const) {
    writeFileSync(join(bin, n), c);
    chmodSync(join(bin, n), 0o755);
  }
  // Un puerto abierto hace de Cloud SQL Auth Proxy.
  proxy = createServer((s) => s.end());
  await new Promise<void>((ok) => proxy.listen(0, '127.0.0.1', ok));
  puerto = (proxy.address() as { port: number }).port;
});

afterAll(() => {
  proxy.close();
  rmSync(dir, { recursive: true, force: true });
});

let corrida = 0;
function correr(script: string, opciones: { existen?: string; entrada?: string; env?: Record<string, string> } = {}) {
  const registro = join(dir, `registro-${++corrida}`);
  const r = spawnSync('bash', [join(INFRA, script)], {
    input: opciones.entrada ?? '',
    encoding: 'utf8',
    env: {
      PATH: `${bin}:${process.env.PATH}`,
      HOME: dir,
      PROYECTO: 'p',
      REGISTRO: registro,
      EXISTEN: opciones.existen ?? '',
      PUERTO_PROXY: String(puerto),
      ...opciones.env,
    },
  });
  const leer = (sufijo = '') => (existsSync(registro + sufijo) ? readFileSync(registro + sufijo, 'utf8') : '');
  const llamadas = leer().split('\n').filter(Boolean);
  return { ...r, llamadas, stdin: leer('.stdin'), sql: leer('.sql'), psql: leer('.psql') };
}

const crea = (llamadas: string[]) => llamadas.filter((l) => / create( |$)/.test(l));

describe('scripts de infra/', () => {
  it('todos pasan bash -n y usan config.sh', () => {
    expect(SCRIPTS.length).toBeGreaterThanOrEqual(16);
    for (const f of SCRIPTS) {
      const r = spawnSync('bash', ['-n', join(INFRA, f)], { encoding: 'utf8' });
      expect(r.status, `${f}: ${r.stderr}`).toBe(0);
      if (/^\d/.test(f)) expect(readFileSync(join(INFRA, f), 'utf8'), f).toContain('source "$(dirname "$0")/config.sh"');
    }
  });

  it('ninguno pasa claves como argumento', () => {
    for (const f of SCRIPTS) {
      const s = readFileSync(join(INFRA, f), 'utf8');
      expect(s, f).not.toMatch(/--password=|--root-password|PGPASSWORD=[^"$]/);
      // Toda lectura de teclado de una clave es sin eco.
      for (const linea of s.split('\n').filter((l) => /\bread\b.*-p/.test(l) && /clave|_texto/i.test(l))) {
        expect(linea, f).toMatch(/read -r -s/);
      }
    }
  });

  it('sin PROYECTO no hace nada', () => {
    const r = spawnSync('bash', [join(INFRA, '01_apis.sh')], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH}` } });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toMatch(/Falta PROYECTO/);
  });

  it('11.3: cuentas de servicio y repositorio; la segunda vez no crea nada', () => {
    const primera = correr('02_cuentas_servicio.sh');
    expect(primera.status, primera.stderr).toBe(0);
    expect(crea(primera.llamadas).map((l) => l.split(' ')[5])).toEqual([
      'sa-panel', 'sa-worker-markana', 'sa-worker-consultora', 'sa-scheduler', 'sa-cloudbuild',
    ]);
    expect(crea(correr('02_cuentas_servicio.sh', { existen: 'service-accounts describe' }).llamadas)).toEqual([]);

    const repo = correr('03_artifact_registry.sh');
    expect(repo.llamadas.at(-1)).toMatch(/artifacts repositories create agencia --repository-format=docker --location=southamerica-west1/);
    expect(crea(correr('03_artifact_registry.sh', { existen: 'repositories describe' }).llamadas)).toEqual([]);
  });

  it('11.4: Cloud SQL con Postgres 16, copias a las 4:00 de Lima y la clave de postgres por el prompt de gcloud', () => {
    const r = correr('04_cloudsql.sh');
    expect(r.status, r.stderr).toBe(0);
    const inst = r.llamadas.find((l) => l.includes('sql instances create'))!;
    expect(inst).toMatch(/agencia-db --database-version=POSTGRES_16 --edition=ENTERPRISE --tier=db-f1-micro/);
    expect(inst).toMatch(/--storage-type=SSD --storage-size=10GB --storage-auto-increase --backup-start-time=09:00/);
    expect(r.llamadas.filter((l) => l.includes('sql databases create')).map((l) => l.split(' ')[5])).toEqual(['markana', 'consultora']);
    expect(r.llamadas.some((l) => l.includes('sql users set-password postgres --instance=agencia-db --prompt-for-password'))).toBe(true);
    // Ya creada: no la crea ni cambia la clave.
    const otra = correr('04_cloudsql.sh', { existen: 'sql (instances|databases) describe' });
    expect(crea(otra.llamadas)).toEqual([]);
    expect(otra.llamadas.some((l) => l.includes('set-password'))).toBe(false);
  });

  it('11.6: buckets privados; cada worker solo el suyo y el panel los dos', () => {
    const b = correr('05_buckets.sh');
    expect(crea(b.llamadas).map((l) => l.split(' ')[5])).toEqual(['gs://p-markana', 'gs://p-consultora', 'gs://p-cloudbuild']);
    for (const l of crea(b.llamadas)) expect(l).toMatch(/--uniform-bucket-level-access --public-access-prevention/);

    const p = correr('06_permisos.sh');
    expect(p.status, p.stderr).toBe(0);
    const buckets = p.llamadas.filter((l) => l.includes('buckets add-iam-policy-binding gs://p-markana'));
    expect(buckets.map((l) => /serviceAccount:([^@]+)/.exec(l)![1])).toEqual(['sa-worker-markana', 'sa-panel']);
    expect(p.llamadas.filter((l) => l.includes('aiplatform.user')).map((l) => /serviceAccount:([^@]+)/.exec(l)![1])).toEqual([
      'sa-worker-markana', 'sa-worker-consultora',
    ]);
    expect(p.llamadas.some((l) => l.includes('sa-cloudbuild') && l.includes('roles/run.admin'))).toBe(true);
    // La cuenta de Cloud Build nunca toca los buckets de las marcas.
    expect(p.llamadas.some((l) => /gs:\/\/p-(markana|consultora)/.test(l) && l.includes('sa-cloudbuild'))).toBe(false);
  });

  it('11.5 y 11.8: los secretos viajan por stdin y cada uno lo lee solo su worker', () => {
    // 3 obligatorias (cada una dos veces), 5 opcionales y la de la consultora en blanco.
    const entrada = ['opencode-1', 'opencode-1', 'apify-2', 'apify-2', 'clima-3', 'clima-3', 'ig-4', '', '', '', '', ''].join('\n') + '\n';
    const r = correr('07_secretos.sh', { entrada });
    expect(r.status, r.stderr).toBe(0);
    expect(crea(r.llamadas).map((l) => l.split(' ')[4])).toEqual(['markana-opencode-key', 'markana-apify', 'markana-clima', 'markana-instagram']);
    for (const l of crea(r.llamadas)) expect(l).toMatch(/--data-file=-/);
    expect(r.stdin.split('\n').filter(Boolean)).toEqual(['opencode-1', 'apify-2', 'clima-3', 'ig-4']);
    for (const v of ['opencode-1', 'apify-2', 'clima-3', 'ig-4']) expect(r.llamadas.join('\n')).not.toContain(v);
    const permisos = r.llamadas.filter((l) => l.includes('secrets add-iam-policy-binding'));
    expect(permisos).toHaveLength(4);
    for (const l of permisos) expect(l).toMatch(/serviceAccount:sa-worker-markana@p\.iam\.gserviceaccount\.com --role=roles\/secretmanager\.secretAccessor/);
  });

  it('Paso 12: usuarios con SQL (no cloudsqlsuperuser), claves a Secret Manager y scripts en orden', () => {
    const claves = ['pg', 'pg', 'wm', 'wm', 'pm', 'pm', 'wc', 'wc', 'pc', 'pc'].join('\n') + '\n';
    const r = correr('08_db_scripts.sh', { entrada: claves });
    expect(r.status, r.stderr).toBe(0);
    // Ninguna clave en los argumentos de gcloud ni de psql.
    for (const v of ['wm', 'pm', 'wc', 'pc']) {
      expect(r.llamadas.some((l) => l.split(' ').includes(v))).toBe(false);
      expect(r.psql).not.toContain(v);
    }
    expect(r.sql).toContain("alter role worker_markana with login nosuperuser nocreatedb nocreaterole password 'wm';");
    expect(r.sql).toContain("alter role panel_consultora with login nosuperuser nocreatedb nocreaterole password 'pc';");
    expect(crea(r.llamadas).map((l) => l.split(' ')[4])).toEqual(['markana-db-worker', 'markana-db-panel', 'consultora-db-worker', 'consultora-db-panel']);
    const lector = (s: string) => /serviceAccount:([^@]+)/.exec(r.llamadas.find((l) => l.includes(`add-iam-policy-binding ${s} `))!)![1];
    expect(lector('markana-db-worker')).toBe('sa-worker-markana');
    expect(lector('markana-db-panel')).toBe('sa-panel');

    // Cada base recibe sus scripts y no los de la otra marca, en orden numérico.
    const aplicados = [...r.sql.matchAll(/values \('([^']+)'\)/g)].map((m) => m[1]);
    const sql = readdirSync(join(RAIZ, 'db', 'sql')).filter((f) => /^\d{3}_.+\.sql$/.test(f)).sort();
    const de = (m: string, o: string) => sql.filter((f) => !f.endsWith(`_${o}.sql`));
    expect(aplicados).toEqual([...de('markana', 'consultora'), ...de('consultora', 'markana')]);
    expect(r.psql).toMatch(/port=\d+ user=postgres dbname=markana sslmode=disable -q -v ON_ERROR_STOP=1 -1 -f -/);
  });

  it('13.1 y 13.6: los 5 trabajos de Markana con sus secretos, y quién puede lanzarlos', () => {
    const existen = 'artifacts docker images|secrets describe markana-(db-worker|opencode-key|apify|clima)';
    const r = correr('10_jobs.sh', { existen });
    expect(r.status, r.stderr).toBe(0);
    const trabajos = r.llamadas.filter((l) => l.includes('run jobs create'));
    expect(trabajos.map((l) => l.split(' ')[5])).toEqual(['markana-plan', 'markana-metricas', 'markana-publicar', 'markana-tendencias', 'markana-rehacer']);
    const de = (j: string) => trabajos.find((l) => l.includes(` ${j} `))!;
    expect(de('markana-plan')).toMatch(/TAREA=plan_semanal/);
    expect(de('markana-plan')).toMatch(/--memory=2Gi --cpu=2 --task-timeout=30m/);
    expect(de('markana-rehacer')).toMatch(/--memory=2Gi --cpu=2 --task-timeout=30m --max-retries=0/);
    expect(de('markana-publicar')).toMatch(/--task-timeout=5m/);
    expect(de('markana-tendencias')).toMatch(/--set-secrets=DB_PASS=markana-db-worker:latest,OPENCODE_KEY=markana-opencode-key:latest,APIFY_TOKEN=markana-apify:latest,CLIMA_API_KEY=markana-clima:latest/);
    // Sin el secreto de Instagram, publicar queda simulado y no pide IG_TOKEN.
    expect(de('markana-publicar')).toMatch(/PUBLICAR_REAL=false/);
    expect(de('markana-publicar')).not.toMatch(/IG_TOKEN/);
    for (const l of trabajos) {
      expect(l).toMatch(/--service-account=sa-worker-markana@p\.iam\.gserviceaccount\.com/);
      expect(l).toMatch(/DB_HOST=\/cloudsql\/p:southamerica-west1:agencia-db/);
      expect(l).toMatch(/ALMACENAMIENTO=gcs,BUCKET=p-markana/);
      expect(l).toMatch(/--image=southamerica-west1-docker\.pkg\.dev\/p\/agencia\/worker:v1/);
    }
    const panel = r.llamadas.filter((l) => l.includes('sa-panel@') && l.includes('jobsExecutorWithOverrides'));
    expect(panel.map((l) => l.split(' ')[5])).toEqual(['markana-plan', 'markana-tendencias', 'markana-rehacer']);
    const prog = r.llamadas.filter((l) => l.includes('sa-scheduler@') && l.includes('run.invoker'));
    expect(prog.map((l) => l.split(' ')[5])).toEqual(['markana-plan', 'markana-metricas', 'markana-publicar', 'markana-tendencias']);
    // Ya existen: los actualiza, no los crea.
    const otra = correr('10_jobs.sh', { existen: existen + '|run jobs describe' });
    expect(otra.llamadas.filter((l) => l.includes('run jobs create'))).toEqual([]);
    expect(otra.llamadas.filter((l) => l.includes('run jobs update'))).toHaveLength(5);
  });

  it('sin las imágenes, las construye con Cloud Build y sa-cloudbuild', () => {
    const r = correr('10_jobs.sh', { existen: 'secrets describe markana-(db-worker|opencode-key)' });
    const build = r.llamadas.find((l) => l.includes('builds submit'))!;
    expect(build).toMatch(/--service-account=projects\/p\/serviceAccounts\/sa-cloudbuild@p\.iam\.gserviceaccount\.com/);
    expect(build).toMatch(/--config=infra\/imagenes\.yaml --substitutions=_REPO=southamerica-west1-docker\.pkg\.dev\/p\/agencia,_ETIQUETA=v1/);
  });

  it('13.2 y 13.3: panel privado con IAP y solo tu correo', () => {
    const r = correr('11_panel.sh', { existen: 'artifacts docker images|secrets describe', env: { CORREO_DUENO: 'tu@ejemplo.com' } });
    expect(r.status, r.stderr).toBe(0);
    const deploy = r.llamadas.find((l) => l.includes('run deploy panel'))!;
    expect(deploy).toMatch(/--no-allow-unauthenticated --iap/);
    expect(deploy).toMatch(/--min-instances=0 --max-instances=2 --timeout=3600/);
    expect(deploy).toMatch(/AUTH_MODO=iap,LANZADOR=cloudrun,ALMACENAMIENTO=gcs/);
    expect(deploy).toMatch(/IAP_AUDIENCE=\/projects\/123456\/locations\/southamerica-west1\/services\/panel/);
    expect(deploy).toMatch(/--set-secrets=DB_PASS_PANEL_MARKANA=markana-db-panel:latest,DB_PASS_PANEL_CONSULTORA=consultora-db-panel:latest/);
    expect(r.llamadas.some((l) => l.includes('iap web add-iam-policy-binding --resource-type=cloud-run --service=panel') && l.includes('user:tu@ejemplo.com'))).toBe(true);
    expect(r.llamadas.some((l) => l.includes('service-123456@gcp-sa-iap') && l.includes('run.invoker'))).toBe(true);
  });

  it('13.5: los 4 horarios en hora de Lima, iguales a los del programador local', async () => {
    const r = correr('12_scheduler.sh');
    const h = r.llamadas.filter((l) => l.includes('scheduler jobs create http'));
    expect(h.map((l) => l.split(' ')[6])).toEqual(['markana-plan-lunes', 'markana-metricas-diarias', 'markana-publicar', 'markana-tendencias-domingo']);
    for (const l of h) expect(l).toMatch(/--time-zone=America\/Lima .*--oauth-service-account-email=sa-scheduler@p\.iam\.gserviceaccount\.com/);
    const { HORARIOS } = await import('../apps/programador/src/horarios.js');
    const horarios = Object.fromEntries(HORARIOS.map((x: { tarea: string; cron: string }) => [x.tarea, x.cron]));
    expect(h[0]).toContain(`--schedule=${horarios.plan_semanal}`);
    expect(h[1]).toContain(`--schedule=${horarios.metricas}`);
    expect(h[2]).toContain(`--schedule=${horarios.publicar}`);
    expect(h[3]).toContain(`--schedule=${horarios.tendencias}`);
    expect(crea(correr('12_scheduler.sh', { existen: 'scheduler jobs describe' }).llamadas)).toEqual([]);
  });
});

describe('verificadores', () => {
  it('99 y 13 fallan y dicen qué falta en un proyecto vacío', () => {
    for (const v of ['99_verificar.sh', '13_verificar.sh']) {
      const r = correr(v);
      expect(r.status, v).toBe(1);
      expect(r.stdout, v).toMatch(/✗ .*\n[\s\S]*Faltan \d+ cosas\./);
      // Solo leen: ningún create, update ni add-iam-policy-binding.
      expect(r.llamadas.filter((l) => /\b(create|update|add-iam-policy-binding|deploy|delete)\b/.test(l)), v).toEqual([]);
    }
  });
});

describe('cloudbuild.yaml (13.4)', () => {
  const y = readFileSync(join(RAIZ, 'cloudbuild.yaml'), 'utf8');

  it('primero npm audit, con la misma imagen fijada de los Dockerfiles', () => {
    const huella = /node:26-slim@sha256:[0-9a-f]{64}/.exec(readFileSync(join(RAIZ, 'apps/worker/Dockerfile'), 'utf8'))![0];
    const primer = y.indexOf('- id: ');
    expect(y.slice(primer)).toMatch(/^- id: auditoria\s+name: (\S+)/);
    expect(/- id: auditoria\s+name: (\S+)/.exec(y)![1]).toBe(huella);
    expect(y).toContain("npm audit --omit=dev --audit-level=high");
    expect(y).toMatch(/waitFor: \[auditoria\]/);
  });

  it('despliega el panel y los 5 trabajos de Markana (corrección 7)', () => {
    expect(/_TRABAJOS: (.+)/.exec(y)![1].trim().split(/\s+/)).toEqual([
      'markana-plan', 'markana-metricas', 'markana-publicar', 'markana-tendencias', 'markana-rehacer',
    ]);
    expect(y).toContain('gcloud run deploy panel');
    expect(y).toMatch(/-f', 'apps\/worker\/Dockerfile'/);
    expect(y).toMatch(/-f', 'apps\/panel\/Dockerfile'/);
  });
});
