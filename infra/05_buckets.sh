#!/usr/bin/env bash
# 11.6, parte 1: un bucket privado por marca, y uno para el código que sube Cloud Build (D149).
source "$(dirname "$0")/config.sh"

paso "Buckets"
for m in $MARCAS; do
  b="$(bucket "$m")"
  if existe storage buckets describe "gs://$b"; then ya "gs://$b"; else
    g storage buckets create "gs://$b" --location="$REGION" \
      --uniform-bucket-level-access --public-access-prevention >/dev/null
    ok "gs://$b"
  fi
done

# Solo el código que se sube a mano para construir (lib_imagenes.sh); se borra a los 7 días.
b="$(bucket cloudbuild)"
if existe storage buckets describe "gs://$b"; then ya "gs://$b"; else
  g storage buckets create "gs://$b" --location="$REGION" \
    --uniform-bucket-level-access --public-access-prevention >/dev/null
  printf '{"rule":[{"action":{"type":"Delete"},"condition":{"age":7}}]}' > "${TMPDIR:-/tmp}/ciclo-cloudbuild.json"
  g storage buckets update "gs://$b" --lifecycle-file="${TMPDIR:-/tmp}/ciclo-cloudbuild.json" >/dev/null
  rm -f "${TMPDIR:-/tmp}/ciclo-cloudbuild.json"
  ok "gs://$b"
fi
