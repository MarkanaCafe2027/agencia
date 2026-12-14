import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Imagen mínima para Docker y Cloud Run: node apps/panel/server.js
  output: "standalone",
  // Monorepo: la salida standalone incluye lo que el panel usa de la raíz.
  outputFileTracingRoot: fileURLToPath(new URL("../..", import.meta.url)),
  // Sin cacheComponents: cada pantalla del panel lee datos privados en cada petición
  // (ver docs/decisiones.md, D29).
  poweredByHeader: false,
  turbopack: {
    root: fileURLToPath(new URL("../..", import.meta.url)),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
