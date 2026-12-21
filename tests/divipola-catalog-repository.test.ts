import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { controlDb } from "@/db/control";
import { divipolaMunicipalities } from "@/db/schema";
import {
  getDivipolaSnapshot,
  invalidateDivipolaCache,
  resolveZoneWithFallbackAsync,
  syncDivipolaFromPayload,
} from "@/lib/divipola-catalog-repository";
import { COLOMBIA_DIVIPOLA_CATALOG } from "@/lib/divipola-catalog";

describe("Repositorio DIVIPOLA", () => {
  afterAll(async () => {
    await controlDb.delete(divipolaMunicipalities).where(eq(divipolaMunicipalities.daneCode, "73001"));
    invalidateDivipolaCache();
  });

  it("cae a seed_fallback con los 95 municipios cuando no hay filas", async () => {
    await controlDb.delete(divipolaMunicipalities);
    invalidateDivipolaCache();
    const snapshot = await getDivipolaSnapshot({ bypassCache: true });
    expect(snapshot.source).toBe("seed_fallback");
    expect(snapshot.municipalities).toHaveLength(COLOMBIA_DIVIPOLA_CATALOG.length);
  });

  it("usa la BD y resuelve zona local con valores numéricos correctos", async () => {
    await syncDivipolaFromPayload({
      municipalities: [
        {
          daneCode: "73001",
          departmentCode: "73",
          department: "Tolima",
          municipality: "Ibagué",
          region: "Andina",
          latitude: 4.4389,
          longitude: -75.2322,
          altitudeMeters: 1285,
          thermalFloor: "Templado",
          avgTempC: 23.0,
          avgHumidityPct: 72,
          nearestMarketHub: "Plaza La 21 Ibagué",
        },
      ],
    });
    invalidateDivipolaCache();

    const zone = await resolveZoneWithFallbackAsync({ daneCode: "73001" });
    expect(zone.coverageScope).toBe("local");
    expect(zone.municipality.latitude).toBe(4.4389);
    expect(typeof zone.municipality.latitude).toBe("number");
  });
});