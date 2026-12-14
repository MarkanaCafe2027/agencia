// Pruebas de pantalla del panel a 1440 y 390 px, contra `next start` con la base local.
//   docker compose up -d db
//   npm run build -w @agencia/panel
//   npm run e2e -w @agencia/panel
// La prueba reinicia la base local (e2e/preparar.ts) y cada archivo carga sus datos (e2e/datos.ts).
// Si tu Chromium no es el que instala Playwright, indica su ruta en PW_CHROMIUM.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineConfig } from "@playwright/test";

const RAIZ = join(import.meta.dirname, "..", "..");
if (existsSync(join(RAIZ, ".env"))) process.loadEnvFile(join(RAIZ, ".env"));

const PUERTO = Number(process.env.PUERTO_E2E ?? 3100);
const chromium = process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {};

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/preparar.ts",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${PUERTO}`,
    trace: "off",
    launchOptions: chromium,
  },
  projects: [
    { name: "computadora-1440", use: { viewport: { width: 1440, height: 900 } } },
    { name: "celular-390", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: `npx next start -p ${PUERTO} -H 127.0.0.1`,
    url: `http://127.0.0.1:${PUERTO}/api/salud`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      AUTH_MODO: "local",
      CORREO_DUENO: "dueno@ejemplo.com",
      DB_HOST: process.env.DB_HOST_PRUEBAS ?? "127.0.0.1",
      DB_PORT: process.env.DB_PORT_PRUEBAS ?? "5432",
      DB_PASS_PANEL_MARKANA: process.env.CLAVE_PANEL_MARKANA ?? "",
      DB_PASS_PANEL_CONSULTORA: process.env.CLAVE_PANEL_CONSULTORA ?? "",
      LANZADOR: "local",
      WORKER_URL_MARKANA: "http://127.0.0.1:3199", // worker de mentira de e2e/preparar.ts
      // El canal en vivo se cierra cada 6 s para probar que el navegador reconecta solo (HU-32 CA3).
      EVENTOS_DURACION_MS: "6000",
      ALMACENAMIENTO: "emulador",
      STORAGE_EMULATOR_HOST: "http://127.0.0.1:3198",
    },
  },
});
