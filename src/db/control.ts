import { drizzle } from "drizzle-orm/node-postgres";
import { runtimePool } from "./runtime-pool";

export const controlPool = runtimePool("CONTROL_DATABASE_URL", "gallinero_control_role", [
  "gallinero_identity_role",
  "gallinero_tenant_role",
  "gallinero_farm_purger",
]);
export const controlDb = drizzle(controlPool);
