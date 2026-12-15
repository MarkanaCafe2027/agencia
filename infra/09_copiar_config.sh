#!/usr/bin/env bash
# 12.3: copia a Cloud SQL la configuración que ajustaste en el panel local (no las piezas de
# prueba). Lee la base local del contenedor db de docker compose, que tiene que estar corriendo.
# No queda ningún archivo: el volcado pasa directo de una base a la otra. Lo que ya existe en la
# nube no se toca (--on-conflict-do-nothing).
#
# Solo las tablas que escribes tú y no apuntan a ids de catálogo (D149). marca, agente_config,
# reglas_estilo y voces ya vienen con sus valores iniciales y apuntan a agentes y proveedores
# cuyos ids cambian de una base a otra: esos ajustes se repiten en Ajustes del panel en la nube.
source "$(dirname "$0")/config.sh"
source "$(dirname "$0")/lib_db.sh"

TABLAS="distritos_objetivo fechas_clave temas_vetados preferencias_marca"

for m in $MARCAS_ACTIVAS; do
  paso "Configuración de $m"
  args=(); for t in $TABLAS; do args+=(-t "$t"); done
  (cd "$RAIZ" && docker compose exec -T db pg_dump -U postgres -d "$m" \
      --data-only --inserts --on-conflict-do-nothing "${args[@]}") | psql_nube "$m"
  ok "$TABLAS"
done
