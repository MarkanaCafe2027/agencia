#!/usr/bin/env bash
# Asegura que las imágenes worker:ETIQUETA y panel:ETIQUETA existan en Artifact Registry; si
# falta alguna, las construye con Cloud Build (infra/imagenes.yaml). Se carga después de config.sh.
ETIQUETA="${ETIQUETA:-v1}"
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"

asegurar_imagenes() {
  if existe artifacts docker images describe "$REPO/worker:$ETIQUETA" && existe artifacts docker images describe "$REPO/panel:$ETIQUETA"; then
    ya "imágenes worker y panel :$ETIQUETA"
    return
  fi
  echo "   Construyendo las imágenes en Cloud Build (unos 10 minutos)…"
  (cd "$RAIZ" && g builds submit . --region="$REGION" --service-account="projects/$PROYECTO/serviceAccounts/$(sa sa-cloudbuild)" \
    --gcs-source-staging-dir="gs://$(bucket cloudbuild)/fuente" --config=infra/imagenes.yaml --substitutions="_REPO=$REPO,_ETIQUETA=$ETIQUETA")
  ok "imágenes worker y panel :$ETIQUETA"
}
