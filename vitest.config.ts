import { defineConfig } from 'vitest/config';

// Dos grupos de pruebas:
//   unidad: no necesitan nada corriendo (npm test).
//   db: necesitan la base local recién reiniciada (npm run test:db).
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'unidad', include: ['test/**/*.test.ts'] } },
      {
        test: {
          name: 'db',
          include: ['db/test/**/*.test.ts'],
          // Comparten la misma base local: un archivo a la vez.
          fileParallelism: false,
        },
      },
    ],
  },
});
