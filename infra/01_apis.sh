#!/usr/bin/env bash
# 11.3, parte 1: activa las APIs que usa la agencia. Activar una que ya está activa no cambia nada.
source "$(dirname "$0")/config.sh"

paso "APIs del proyecto $PROYECTO"
g services enable \
  run.googleapis.com sqladmin.googleapis.com secretmanager.googleapis.com \
  artifactregistry.googleapis.com cloudbuild.googleapis.com cloudscheduler.googleapis.com \
  storage.googleapis.com iap.googleapis.com iam.googleapis.com iamcredentials.googleapis.com \
  aiplatform.googleapis.com texttospeech.googleapis.com logging.googleapis.com \
  monitoring.googleapis.com cloudresourcemanager.googleapis.com
ok "APIs activas"
