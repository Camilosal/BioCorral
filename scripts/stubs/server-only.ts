// Stub del marcador `server-only` de Next.js para los consumidores fuera del bundler:
// Vitest (vitest.config.ts) y los CLI de BD (tsconfig.cli.json). Next lo resuelve
// internamente en el build; el paquete original lanza una excepción fuera de él.
// Vive bajo scripts/, no tests/, porque la imagen de producción excluye tests/
// (.dockerignore) y `npm run db:bootstrap` debe poder resolverlo dentro del contenedor.
export {};
