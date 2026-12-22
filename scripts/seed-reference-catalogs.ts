import { config as loadEnv } from "dotenv";
loadEnv({ path: ".env.local" });
loadEnv();

import { seedIcaVademecumIfEmpty } from "@/lib/ica-vademecum-repository";
import { seedNormativeCatalogIfEmpty } from "@/lib/normative-catalog-repository";
import { seedDivipolaIfEmpty } from "@/lib/divipola-catalog-repository";
import { seedFeedMasterIfEmpty } from "@/lib/feeding/feed-master-repository";
import { seedReferenceSettingsIfEmpty } from "@/lib/configuration/reference-settings-repository";

async function main() {
  const [ica, normativa, divipola, feedMaster, referenceSettings] = await Promise.all([
    seedIcaVademecumIfEmpty(),
    seedNormativeCatalogIfEmpty(),
    seedDivipolaIfEmpty(),
    seedFeedMasterIfEmpty(),
    seedReferenceSettingsIfEmpty(),
  ]);
  console.log("ica_vademecum:", ica);
  console.log("normative_catalog:", normativa);
  console.log("divipola:", divipola);
  console.log("feed_master:", feedMaster);
  console.log("reference_settings:", referenceSettings);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
