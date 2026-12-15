#!/usr/bin/env bash
# 13.7, pasos 5 y 6: sube el libro de marca (markana_marca/logos, referencias y patrones) al bucket
# real de Markana, bajo marca/<carpeta>/, y registra las referencias en la base (una sola vez).
# Con ENCENDER_VERTEX=1 además pasa el interruptor de imagen (Gemini 2.5 Flash Image, D155) y
# video (Veo 3.1) a Vertex (D149).
source "$(dirname "$0")/config.sh"

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
B="gs://$(bucket markana)"

paso "Libro de marca en $B/marca/"
for c in logos referencias patrones; do
  [ -d "$RAIZ/markana_marca/$c" ] || falla "No encuentro markana_marca/$c (los archivos no están en Git, D01)."
  g storage rsync "$RAIZ/markana_marca/$c" "$B/marca/$c" --exclude='(^|/)\.' >/dev/null
  ok "marca/$c"
done

source "$(dirname "$0")/lib_db.sh"

paso "Referencias en la base markana"
ya_estan=$(printf "select count(*) from control.scripts_aplicados where nombre = 'referencias_marca.sql';" | psql_nube markana -A -t)
if [ "$ya_estan" = "1" ]; then ya "referencias_marca.sql"; else
  { cat "$RAIZ/markana_marca/referencias_marca.sql"
    printf "\ninsert into control.scripts_aplicados (nombre) values ('referencias_marca.sql');\n"; } | psql_nube markana
  ok "referencias_marca.sql"
fi

if [ "${ENCENDER_VERTEX:-0}" = "1" ]; then
  paso "Interruptor de medios: Vertex"
  printf "select usar_proveedor('imagen', 'vertex_gemini_imagen');\nselect usar_proveedor('video', 'vertex_veo');\n" | psql_nube markana >/dev/null
  ok "imagen: vertex_gemini_imagen · video: vertex_veo"
fi
