#!/usr/bin/env bash
# 11.5, 11.8, 13.6 y 13.8: las claves de servicios externos, por marca. Cada una la lee solo el
# worker de su marca. Las de la base las guarda 08_db_scripts.sh. Para cambiar una: REEMPLAZAR=1.
# SOLO=consultora pide solo las de esa marca (por ejemplo, para cambiar el relleno de 20_consultora.sh).
# SECRETO=nombre pide solo ese: REEMPLAZAR=1 SECRETO=markana-opencode-key (D179).
source "$(dirname "$0")/config.sh"
SOLO="${SOLO:-}"

# nombre-del-secreto|Variable del worker|obligatoria (1) u opcional (0)
SECRETOS_MARKANA="
markana-opencode-key|OPENCODE_KEY (modelos de los agentes; varias, separadas por coma)|1
markana-apify|APIFY_TOKEN (tendencias de TikTok)|1
markana-clima|CLIMA_API_KEY (Weather API de Google Maps Platform)|1
markana-instagram|IG_TOKEN (Meta, para publicar en Instagram)|0
markana-facebook|FB_PAGE_TOKEN (Meta, para publicar en Facebook)|0
markana-flux-key|MARKANA_FLUX_KEY (FLUX, opcional)|0
markana-fal-key|MARKANA_FAL_KEY (FAL para Kling, opcional)|0
markana-runway-key|MARKANA_RUNWAY_KEY (Runway, opcional)|0
markana-elevenlabs-key|MARKANA_ELEVENLABS_KEY (ElevenLabs, voces reales clonadas con permiso; opcional, D169)|0
markana-kling-key|MARKANA_KLING_KEY (API oficial de Kling para video, kling.ai/dev/api-key; opcional, D173)|0
markana-higgsfield-key|MARKANA_HIGGSFIELD_KEY (Higgsfield, respaldo de video: Key ID y Secret como ID:SECRET; opcional, D175)|0
"

pedir_y_guardar() {
  local marca="$1" lista="$2" nombre texto oblig valor
  # La lista va por el descriptor 3: el teclado (stdin) queda para las claves.
  while IFS='|' read -r -u 3 nombre texto oblig; do
    [ -n "$nombre" ] || continue
    [ -z "${SECRETO:-}" ] || [ "$nombre" = "$SECRETO" ] || continue
    if existe secrets describe "$nombre" && [ "${REEMPLAZAR:-0}" != "1" ]; then
      # Igual se asegura de que lo lea su worker.
      g secrets add-iam-policy-binding "$nombre" --member="serviceAccount:$(sa "sa-worker-$marca")" \
        --role=roles/secretmanager.secretAccessor >/dev/null
      ya "$nombre"
      continue
    fi
    if [ "$oblig" = "1" ]; then pedir_clave valor "$texto"; else pedir_clave_opcional valor "$texto"; fi
    if [ -z "$valor" ]; then echo "   · $nombre: saltado"; continue; fi
    guardar_secreto "$nombre" "$valor" "sa-worker-$marca"
    valor=""
  done 3<<< "$lista"
}

if [ -z "$SOLO" ] || [ "$SOLO" = markana ]; then
  paso "Secretos de Markana"
  pedir_y_guardar markana "$SECRETOS_MARKANA"
fi

# La consultora está apagada (Paso 14): su clave de modelos es opcional por ahora.
if [ -z "$SOLO" ] || [ "$SOLO" = consultora ]; then
  paso "Secretos de la consultora"
  pedir_y_guardar consultora "consultora-opencode-key|OPENCODE_KEY de la consultora|0"
fi
