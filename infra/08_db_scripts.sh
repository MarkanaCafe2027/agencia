#!/usr/bin/env bash
# Paso 12: los usuarios de cada marca y los scripts de db/sql/ en Cloud SQL, en el mismo orden
# que en local (como npm run db:reset:local, sin borrar nada).
#
# - Se conecta por Cloud SQL Auth Proxy (lib_db.sh).
# - Crea worker_<marca> y panel_<marca> con SQL, no con gcloud: así no entran al rol
#   cloudsqlsuperuser y solo tienen los permisos de 004 (D149). Sus claves quedan en Secret
#   Manager: <marca>-db-worker (solo su worker) y <marca>-db-panel (solo sa-panel).
# - Cada script corre en una transacción y se anota en control.scripts_aplicados: si lo vuelves a
#   correr, solo aplica los nuevos.
# - Al final carga skills/*/SKILL.md en skill_versiones, como npm run skills:cargar en local
#   (D157): solo crea una versión nueva del agente cuyo skill cambió. Necesita Node.
source "$(dirname "$0")/config.sh"

source "$(dirname "$0")/lib_db.sh"

paso "Usuarios de cada marca"
for m in $MARCAS; do
  for rol in worker panel; do
    usuario="${rol}_$m"
    secreto="$m-db-$rol"
    cuenta=$([ "$rol" = worker ] && echo "sa-worker-$m" || echo sa-panel)
    hay_rol=$(printf "select 1 from pg_roles where rolname = '%s';" "$usuario" | psql_nube postgres -A -t)
    if [ "$hay_rol" = "1" ] && existe secrets describe "$secreto" && [ "${REEMPLAZAR:-0}" != "1" ]; then
      ya "$usuario (su clave ya está en $secreto; para cambiarla: REEMPLAZAR=1)"
      continue
    fi
    pedir_clave clave "Clave de $usuario"
    # Sin «nosuperuser»: en Cloud SQL postgres no es superusuario y no puede usarlo (D153). Un rol
    # nuevo nace sin superusuario y postgres no podría dárselo.
    psql_nube postgres <<SQL
do \$\$ begin
  if not exists (select from pg_roles where rolname = '$usuario') then create role $usuario login; end if;
end \$\$;
alter role $usuario with login nocreatedb nocreaterole password $(sql_texto "$clave");
SQL
    # La clave acaba de cambiar en la base: el secreto la guarda siempre, aunque ya existiera
    # (por ejemplo, con el relleno de 20_consultora.sh).
    REEMPLAZAR=1 guardar_secreto "$secreto" "$clave" "$cuenta"
    clave=""
    ok "$usuario"
  done
done

paso "Scripts de db/sql/"
for m in $MARCAS; do
  psql_nube "$m" <<'SQL'
create schema if not exists control;
revoke all on schema control from public;
create table if not exists control.scripts_aplicados (nombre text primary key, aplicado_en timestamptz not null default now());
SQL
  aplicados=$(printf 'select nombre from control.scripts_aplicados;' | psql_nube "$m" -A -t)
  for f in "$RAIZ"/db/sql/[0-9][0-9][0-9]_*.sql; do
    n="$(basename "$f")"
    # Un script con sufijo de la otra marca no corre en esta base (como en local).
    otra=0; for o in $MARCAS; do [ "$o" != "$m" ] && [[ "$n" == *"_$o.sql" ]] && otra=1; done
    [ "$otra" = 1 ] && continue
    if grep -qxF "$n" <<< "$aplicados"; then continue; fi
    { cat "$f"; printf "\ninsert into control.scripts_aplicados (nombre) values ('%s');\n" "$n"; } | psql_nube "$m"
    ok "$m: $n"
  done
done
ok "Bases al día"

paso "Skills de los agentes (skills/*/SKILL.md)"
command -v node >/dev/null || falla "Necesitas Node para leer los skills (Cloud Shell ya lo trae)."
sql_skills="$(node "$RAIZ/scripts/cargar-skills.mjs" --sql)" || falla "No pude leer los skills de skills/."
for m in $MARCAS; do
  nuevas=$(printf '%s\n' "$sql_skills" | psql_nube "$m" -A -t | grep -E ' v[0-9]+$' || true)
  if [ -n "$nuevas" ]; then ok "$m: $(echo "$nuevas" | wc -l | tr -d ' ') versiones nuevas ($(echo "$nuevas" | paste -sd, - | sed 's/,/, /g'))"
  else ok "$m: skills sin cambios"; fi
done
