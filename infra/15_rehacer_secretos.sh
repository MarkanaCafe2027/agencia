#!/usr/bin/env bash
# Borra uno o más secretos de servicios externos y los vuelve a crear con una clave nueva (D151).
# Para cuando un secreto quedó malogrado. Solo acepta los de 07_secretos.sh (nunca las claves de
# la base, que van con 08 y REEMPLAZAR=1).
#
# Uso:  PROYECTO=tu-id-de-proyecto bash infra/15_rehacer_secretos.sh markana-facebook markana-flux-key
#
# Pide confirmación, borra el secreto con todas sus versiones, pide la clave nueva dos veces sin
# mostrarla (viaja por stdin) y da acceso solo al worker de su marca. Los trabajos lo leen como
# «:latest» al correr, así que no hace falta volver a desplegarlos.
source "$(dirname "$0")/config.sh"

[ "$#" -gt 0 ] || falla "Di qué secretos rehacer, por ejemplo: bash $0 markana-facebook markana-flux-key"

# Antes de borrar nada, todos deben ser secretos de 07_secretos.sh.
LISTA="$(dirname "$0")/07_secretos.sh"
for nombre in "$@"; do
  grep -qE "(^|\")$nombre\|" "$LISTA" || falla "$nombre no es un secreto de servicios externos (mira 07_secretos.sh)."
done

for nombre in "$@"; do
  marca="${nombre%%-*}"
  paso "$nombre (lo lee sa-worker-$marca)"
  if existe secrets describe "$nombre"; then
    IFS= read -r -p "   Se borra con todas sus versiones. ¿Seguro? Escribe sí: " resp
    if [ "$resp" != "sí" ] && [ "$resp" != "si" ]; then echo "   · $nombre: no se tocó"; continue; fi
    g secrets delete "$nombre" >/dev/null
    ok "$nombre borrado"
  else
    echo "   · $nombre no existía: solo se crea"
  fi
  pedir_clave valor "Clave nueva de $nombre"
  # REEMPLAZAR=1: si el borrado aún no se nota, igual queda la clave nueva como «latest».
  REEMPLAZAR=1 guardar_secreto "$nombre" "$valor" "sa-worker-$marca"
  valor=""
done

echo
echo "   Listo. Los trabajos usan la clave nueva en su próxima ejecución."
