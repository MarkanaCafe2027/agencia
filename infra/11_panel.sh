#!/usr/bin/env bash
# 13.2 y 13.3: el panel en Cloud Run, privado (sin acceso público) y detrás de IAP; solo tu
# correo entra. min-instances 0: no cuesta nada mientras no lo usas. D149.
#
# Pide CORREO_DUENO si no lo das (no es un secreto, pero tampoco va en el repositorio).
source "$(dirname "$0")/config.sh"
source "$(dirname "$0")/lib_imagenes.sh"

if [ -z "${CORREO_DUENO:-}" ]; then
  read -r -p "   Tu correo de Google (el único que entra al panel): " CORREO_DUENO
fi
[[ "$CORREO_DUENO" == *@*.* ]] || falla "CORREO_DUENO no parece un correo."

NUMERO="$(g projects describe "$PROYECTO" --format='value(projectNumber)')"
[ -n "$NUMERO" ] || falla "No pude leer el número del proyecto."

paso "Imágenes"
asegurar_imagenes

SECRETOS="DB_PASS_PANEL_MARKANA=markana-db-panel:latest"
existe secrets describe consultora-db-panel && SECRETOS+=",DB_PASS_PANEL_CONSULTORA=consultora-db-panel:latest"

# Separadas con «;» (el ^;^ de gcloud): MARCAS_ACTIVAS lleva comas. Solo las marcas de esa lista
# están encendidas en el panel; las demás solo dejan usar Ajustes (Paso 14.1, D150).
ENV="AUTH_MODO=iap;LANZADOR=cloudrun;ALMACENAMIENTO=gcs;MARCAS_ACTIVAS=${MARCAS_ACTIVAS// /,}"
ENV+=";DB_HOST=/cloudsql/$CONEXION_SQL;GOOGLE_CLOUD_PROJECT=$PROYECTO;REGION=$REGION"
ENV+=";BUCKET_MARKANA=$(bucket markana);BUCKET_CONSULTORA=$(bucket consultora)"
ENV+=";CORREO_DUENO=$CORREO_DUENO;IAP_AUDIENCE=/projects/$NUMERO/locations/$REGION/services/panel"

paso "Servicio panel"
g run deploy panel --region="$REGION" \
  --image="$REPO/panel:$ETIQUETA" \
  --service-account="$(sa sa-panel)" \
  --add-cloudsql-instances="$CONEXION_SQL" \
  --set-env-vars="^;^$ENV" \
  --set-secrets="$SECRETOS" \
  --memory=1Gi --min-instances=0 --max-instances=2 --timeout=3600 \
  --no-allow-unauthenticated --iap >/dev/null
ok "panel desplegado con IAP"

paso "IAP: solo tú"
AGENTE_IAP="service-$NUMERO@gcp-sa-iap.iam.gserviceaccount.com"
invocador() {
  g run services add-iam-policy-binding panel --region="$REGION" \
    --member="serviceAccount:$AGENTE_IAP" --role=roles/run.invoker >/dev/null 2>&1
}
if ! invocador; then
  # La cuenta de IAP se crea sola al activar IAP; si aún no existe, se pide (necesita gcloud beta).
  g beta services identity create --service=iap.googleapis.com >/dev/null
  invocador || falla "No pude dar a IAP permiso para llamar al panel."
fi
ok "IAP puede llamar al panel"
g iap web add-iam-policy-binding --resource-type=cloud-run --service=panel --region="$REGION" \
  --member="user:$CORREO_DUENO" --role=roles/iap.httpsResourceAccessor >/dev/null
ok "acceso solo para $CORREO_DUENO"

echo
echo "   URL: $(g run services describe panel --region="$REGION" --format='value(status.url)')"
echo "   Activa la verificación en dos pasos de tu cuenta de Google (13.3, paso 4)."
