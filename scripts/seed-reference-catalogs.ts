import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
loadEnv();

import { seedIcaVademecumIfEmpty } from "@/lib/ica-vademecum-repository";
import { seedNormativeCatalogIfEmpty } from "@/lib/normative-catalog-repository";
import { seedDivipolaIfEmpty } from "@/lib/divipola-catalog-repository";

async function main() {
  const [ica, normativa, divipola] = await Promise.all([
    seedIcaVademecumIfEmpty(),
    seedNormativeCatalogIfEmpty(),
    seedDivipolaIfEmpty(),
  ]);
  console.log("ica_vademecum:", ica);
  console.log("normative_catalog:", normativa);
  console.log("divipola:", divipola);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
