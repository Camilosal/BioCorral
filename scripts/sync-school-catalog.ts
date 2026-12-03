import { db, pool } from "@/db/maintenance";
import { syncSchoolCatalogFromPayload, type RemoteCatalogPayload } from "@/lib/school-catalog-repository";

async function main() {
  const baseUrl = (process.env.FORMACION_API_URL || "http://127.0.0.1:4328").replace(/\/+$/, "");
  const res = await fetch(`${baseUrl}/api/public/biocorral/catalogo`, {
    method: "GET",
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  const payload = (await res.json().catch(() => null)) as
    | (RemoteCatalogPayload & { ok?: boolean; modules?: unknown[]; microlessons?: unknown[] })
    | null;

  if (!res.ok || !payload?.ok || !Array.isArray(payload.modules) || !Array.isArray(payload.microlessons)) {
    throw new Error(`No se pudo consultar catálogo de Formación (${res.status}).`);
  }

  const synced = await syncSchoolCatalogFromPayload(payload, db);
  console.log(JSON.stringify({ ok: true, sourceUrl: baseUrl, ...synced }));
}

main()
  .catch((err) => {
    console.error("Error sincronizando escuela BioCorral:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end().catch(() => {});
  });
