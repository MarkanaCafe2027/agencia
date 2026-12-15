#!/usr/bin/env bash
# 11.6 parte 2, 11.7 y 13.4 parte 3: los permisos de cada cuenta. Agregar un permiso que ya
# está no cambia nada. Los de los secretos los da cada secreto (07 y 08); los de los trabajos,
# 10_jobs.sh.
source "$(dirname "$0")/config.sh"

rol_proyecto() { g projects add-iam-policy-binding "$PROYECTO" --member="serviceAccount:$(sa "$1")" --role="$2" --condition=None >/dev/null && ok "$1: $2"; }
rol_bucket() { g storage buckets add-iam-policy-binding "gs://$1" --member="serviceAccount:$(sa "$2")" --role="$3" >/dev/null && ok "$2: $3 en gs://$1"; }

paso "Buckets: cada worker solo el suyo; el panel, los dos"
for m in $MARCAS; do
  rol_bucket "$(bucket "$m")" "sa-worker-$m" roles/storage.objectAdmin
  rol_bucket "$(bucket "$m")" sa-panel roles/storage.objectAdmin
done

paso "Conectarse a Cloud SQL"
for c in sa-panel sa-worker-markana sa-worker-consultora; do rol_proyecto "$c" roles/cloudsql.client; done

paso "Vertex AI para los workers (11.7)"
for m in $MARCAS; do rol_proyecto "sa-worker-$m" roles/aiplatform.user; done

paso "Registros de los trabajos y del panel"
for c in sa-panel sa-worker-markana sa-worker-consultora sa-cloudbuild; do rol_proyecto "$c" roles/logging.logWriter; done

paso "Despliegue automático (13.4)"
rol_bucket "$(bucket cloudbuild)" sa-cloudbuild roles/storage.objectViewer
rol_proyecto sa-cloudbuild roles/run.admin
rol_proyecto sa-cloudbuild roles/artifactregistry.writer
# Desplegar con una cuenta de servicio exige poder «actuar como» ella: solo sobre las de la agencia.
for c in sa-panel sa-worker-markana sa-worker-consultora; do
  g iam service-accounts add-iam-policy-binding "$(sa "$c")" \
    --member="serviceAccount:$(sa sa-cloudbuild)" --role=roles/iam.serviceAccountUser >/dev/null
  ok "sa-cloudbuild actúa como $c"
done
