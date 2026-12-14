#!/bin/bash
# Postgres lo corre solo la primera vez que arranca (volumen datos-db vacío).
# Crea las dos bases y los cuatro usuarios con las claves de .env.
set -e
psql -v ON_ERROR_STOP=1 --username postgres <<-SQL
	CREATE DATABASE markana;
	CREATE DATABASE consultora;
	CREATE ROLE worker_markana    LOGIN PASSWORD '${CLAVE_WORKER_MARKANA}';
	CREATE ROLE panel_markana     LOGIN PASSWORD '${CLAVE_PANEL_MARKANA}';
	CREATE ROLE worker_consultora LOGIN PASSWORD '${CLAVE_WORKER_CONSULTORA}';
	CREATE ROLE panel_consultora  LOGIN PASSWORD '${CLAVE_PANEL_CONSULTORA}';
SQL
