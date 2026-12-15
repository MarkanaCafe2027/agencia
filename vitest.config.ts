import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Las pruebas usan el código fuente del paquete compartido, sin compilarlo antes.
const alias = {
  '@agencia/estilo': fileURLToPath(new URL('./packages/estilo/src/index.ts', import.meta.url)),
  '@/': fileURLToPath(new URL('./apps/panel/', import.meta.url)),
};

// Dos grupos de pruebas:
//   unidad: no necesitan nada corriendo (npm test).
//   db: necesitan la base local (docker compose up -d db) y la reinician (npm run test:db).
export default defineConfig({
  resolve: { alias },
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'unidad',
          include: [
            'test/**/*.test.ts',
            'packages/*/test/**/*.test.ts', 'apps/worker/test/unidad/**/*.test.ts',
            'apps/panel/test/unidad/**/*.test.ts', 'apps/programador/test/**/*.test.ts',
          ],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'db',
          include: ['db/test/**/*.test.ts', 'apps/worker/test/db/**/*.test.ts', 'apps/panel/test/db/**/*.test.ts'],
          // Comparten la misma base local: un archivo a la vez.
          fileParallelism: false,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
