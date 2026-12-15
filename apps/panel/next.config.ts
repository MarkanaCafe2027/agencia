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
  // Biblioteca (E2d): sharp y heic-decode traen binarios y WASM; se cargan desde node_modules.
  serverExternalPackages: ["sharp", "heic-decode", "libheif-js"],
  experimental: {
    // Subida local de fotos de hasta 20 MB a través del panel (D119). El proxy corta a 10 MB por defecto.
    proxyClientMaxBodySize: "21mb",
  },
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
