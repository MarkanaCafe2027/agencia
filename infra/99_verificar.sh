#!/usr/bin/env bash
# «Listo cuando» del Paso 11 (y de la base del Paso 12). Solo lee: no cambia nada.
# Sale con 1 si algo falta. La facturación, el presupuesto y la alerta trabajo-fallido se
# revisan en la consola (11.2 y 11.9).
source "$(dirname "$0")/config.sh"
set +e
FALLAS=0
si() { printf '   ✓ %s\n' "$*"; }
no() { printf '   ✗ %s\n' "$*"; FALLAS=$((FALLAS + 1)); }
revisar() { local texto="$1"; shift; if "$@" >/dev/null 2>&1; then si "$texto"; else no "$texto"; fi; }

paso "Cuentas de servicio y repositorio"
for c in sa-panel sa-worker-markana sa-worker-consultora sa-scheduler sa-cloudbuild; do
  revisar "$c" existe iam service-accounts describe "$(sa "$c")"
done
revisar "Artifact Registry: agencia" existe artifacts repositories describe agencia --location="$REGION"

paso "Cloud SQL"
estado=$(g sql instances describe "$INSTANCIA" --format='value(state)' 2>/dev/null)
[ "$estado" = RUNNABLE ] && si "$INSTANCIA en verde" || no "$INSTANCIA en verde (está: ${estado:-no existe})"
for m in $MARCAS; do revisar "base $m" existe sql databases describe "$m" --instance="$INSTANCIA"; done

paso "Secretos: cada uno lo lee una sola cuenta"
for s in $(g secrets list --format='value(name)' 2>/dev/null); do
  n="${s##*/}"
  lectores=$(lectores_de "$n" 2>/dev/null | sort -u)
  cuantos=$(printf '%s' "$lectores" | grep -c . )
  marca="${n%%-*}"
  case "$n" in
    *-db-panel) esperado="serviceAccount:$(sa sa-panel)" ;;
    *) esperado="serviceAccount:$(sa "sa-worker-$marca")" ;;
  esac
  if [ "$cuantos" = 1 ] && [ "$lectores" = "$esperado" ]; then si "$n → ${esperado#serviceAccount:}"; else no "$n lo leen: ${lectores:-nadie}"; fi
done
for s in markana-db-worker markana-db-panel markana-opencode-key markana-apify markana-clima consultora-db-worker consultora-db-panel; do
  existe secrets describe "$s" || no "falta el secreto $s"
done

paso "Buckets privados"
for m in $MARCAS cloudbuild; do
  pap=$(g storage buckets describe "gs://$(bucket "$m")" --format='value(public_access_prevention)' 2>/dev/null)
  [ "$pap" = enforced ] && si "gs://$(bucket "$m") no es público" || no "gs://$(bucket "$m") (prevención de acceso público: ${pap:-no existe})"
done
for m in $MARCAS; do
  otros=$(g storage buckets get-iam-policy "gs://$(bucket "$m")" --format=json 2>/dev/null | grep -o 'sa-worker-[a-z]*' | sort -u | grep -v "sa-worker-$m")
  [ -z "$otros" ] && si "gs://$(bucket "$m"): ningún otro worker" || no "gs://$(bucket "$m") también lo usa: $otros"
done

paso "Vertex AI para los workers"
roles=$(g projects get-iam-policy "$PROYECTO" --flatten='bindings[].members' --filter='bindings.role=roles/aiplatform.user' --format='value(bindings.members)' 2>/dev/null)
for m in $MARCAS; do
  grep -q "$(sa "sa-worker-$m")" <<< "$roles" && si "sa-worker-$m: aiplatform.user" || no "sa-worker-$m sin aiplatform.user"
done

echo
if [ "$FALLAS" = 0 ]; then echo "Paso 11 listo. Revisa en la consola el presupuesto (11.2) y la alerta trabajo-fallido (11.9)."; else echo "Faltan $FALLAS cosas."; exit 1; fi
