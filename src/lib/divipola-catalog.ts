export type ColombianRegion =
  | "Andina"
  | "Caribe"
  | "Pacífica"
  | "Orinoquía"
  | "Amazonía";

export type ThermalFloor = "Calido" | "Templado" | "Frio" | "Paramo";

export interface DivipolaMunicipality {
  daneCode: string;
  departmentCode: string;
  department: string;
  municipality: string;
  region: ColombianRegion;
  latitude: number;
  longitude: number;
  altitudeMeters: number;
  thermalFloor: ThermalFloor;
  avgTempC: number;
  avgHumidityPct: number;
  nearestMarketHub: string;
}

function normalizeText(value?: string | null): string {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

export function getMunicipalitiesByDepartment(
  department: string | null | undefined,
  catalog: DivipolaMunicipality[],
): DivipolaMunicipality[] {
  const normDept = normalizeText(department);
  if (!normDept) return catalog;
  return catalog.filter((m) => normalizeText(m.department) === normDept);
}

export function inferThermalFloorByAltitude(altitudeMeters: number): ThermalFloor {
  if (altitudeMeters >= 2850) return "Paramo";
  if (altitudeMeters >= 1950) return "Frio";
  if (altitudeMeters >= 1000) return "Templado";
  return "Calido";
}

export function resolveDivipolaMunicipality(
  codeOrCity: string | null | undefined,
  department: string | null | undefined,
  catalog: DivipolaMunicipality[],
): DivipolaMunicipality {
  const clean = normalizeText(codeOrCity);
  const cleanDept = normalizeText(department);

  if (clean) {
    const byCode = catalog.find((m) => m.daneCode === clean);
    if (byCode) return byCode;

    if (cleanDept) {
      const exactDeptCity = catalog.find(
        (m) =>
          normalizeText(m.department) === cleanDept &&
          (normalizeText(m.municipality) === clean || normalizeText(m.municipality).includes(clean)),
      );
      if (exactDeptCity) return exactDeptCity;
    }

    const exactCity = catalog.find(
      (m) => normalizeText(m.municipality) === clean,
    );
    if (exactCity) return exactCity;

    const partialCity = catalog.find((m) =>
      normalizeText(m.municipality).includes(clean),
    );
    if (partialCity) return partialCity;
  }

  if (cleanDept) {
    const byDept = catalog.find(
      (m) =>
        normalizeText(m.department) === cleanDept ||
        normalizeText(m.department).includes(cleanDept),
    );
    if (byDept) return byDept;
  }

  if (clean) {
    const byDeptFromCity = catalog.find((m) =>
      normalizeText(m.department).includes(clean),
    );
    if (byDeptFromCity) return byDeptFromCity;
  }

  return catalog[0];
}

export type ZoneCoverageScope = "local" | "regional" | "nacional";

export interface ZoneResolutionResult {
  municipality: DivipolaMunicipality;
  coverageScope: ZoneCoverageScope;
  coverageLabel: string;
  periodLabel: string;
  matchedDepartment: string;
  matchedRegion: ColombianRegion | "Nacional";
}

/**
 * Error explícito lanzado cuando el catálogo DIVIPOLA está vacío y se intenta
 * resolver una zona. Cumple el contrato de la spec: fallo visible y explícito
 * (no TypeError opaco ni fallback silencioso a datos stale).
 */
export class EmptyDivipolaCatalogError extends Error {
  constructor(context: string) {
    super(
      `Catálogo DIVIPOLA vacío: no se puede resolver zona (${context}). ` +
      "Ejecuta el seed de referencia (npm run db:seed-reference-catalogs) o sincroniza desde la UI.",
    );
    this.name = "EmptyDivipolaCatalogError";
  }
}

function averageMunicipalities(
  items: DivipolaMunicipality[],
  fallbackLabel: string,
  department: string,
  region: ColombianRegion,
  catalog: DivipolaMunicipality[],
): DivipolaMunicipality {
  if (items.length === 0 && catalog.length === 0) {
    throw new EmptyDivipolaCatalogError(fallbackLabel);
  }
  const n = Math.max(1, items.length);
  const avgLat = Number((items.reduce((s, m) => s + m.latitude, 0) / n).toFixed(4));
  const avgLon = Number((items.reduce((s, m) => s + m.longitude, 0) / n).toFixed(4));
  const avgAlt = Math.round(items.reduce((s, m) => s + m.altitudeMeters, 0) / n);
  const avgTemp = Number((items.reduce((s, m) => s + m.avgTempC, 0) / n).toFixed(1));
  const avgHum = Math.round(items.reduce((s, m) => s + m.avgHumidityPct, 0) / n);
  const first = items[0] || catalog[0];

  return {
    daneCode: first.daneCode,
    departmentCode: first.departmentCode,
    department,
    municipality: fallbackLabel,
    region,
    latitude: avgLat,
    longitude: avgLon,
    altitudeMeters: avgAlt,
    thermalFloor: inferThermalFloorByAltitude(avgAlt),
    avgTempC: avgTemp,
    avgHumidityPct: avgHum,
    nearestMarketHub: first.nearestMarketHub,
  };
}

/**
 * Resuelve los datos territoriales y climáticos base de la granja en cascada de 3 niveles:
 * 1. Zona local exacta (código DANE o municipio DIVIPOLA)
 * 2. Promedio regional (departamento o macro-región del último periodo disponible)
 * 3. Promedio nacional Colombia (último periodo disponible)
 */
export function resolveZoneWithFallback(
  input: {
    daneCode?: string | null;
    city?: string | null;
    department?: string | null;
    country?: string | null;
    periodLabel?: string;
  },
  catalog: DivipolaMunicipality[],
): ZoneResolutionResult {
  const periodLabel = input.periodLabel || "Último periodo disponible";
  const normCode = normalizeText(input.daneCode);
  const normCity = normalizeText(input.city);
  const normDept = normalizeText(input.department);
  const normCountry = normalizeText(input.country);

  const isForeignCountry =
    normCountry !== "" &&
    normCountry !== "colombia" &&
    !normCountry.includes("colombia");

  if (!isForeignCountry) {
    // 1. Coincidencia exacta por código DANE
    if (normCode) {
      const byCode = catalog.find((m) => m.daneCode === normCode);
      if (byCode) {
        return {
          municipality: byCode,
          coverageScope: "local",
          coverageLabel: `Zona local: ${byCode.municipality}, ${byCode.department} (DANE ${byCode.daneCode})`,
          periodLabel,
          matchedDepartment: byCode.department,
          matchedRegion: byCode.region,
        };
      }
    }

    // 2. Coincidencia exacta por municipio (+ departamento opcional cuando hay homónimos)
    if (normCity) {
      const byCityInDept = normDept
        ? catalog.find((m) => {
            const munNorm = normalizeText(m.municipality);
            const matchesCity =
              munNorm === normCity || (normCity.length >= 4 && munNorm.includes(normCity));
            return (
              matchesCity &&
              (normalizeText(m.department) === normDept || normalizeText(m.department).includes(normDept))
            );
          })
        : undefined;
      const byCityAny =
        byCityInDept ||
        catalog.find((m) => {
          const munNorm = normalizeText(m.municipality);
          return munNorm === normCity || (normCity.length >= 4 && munNorm.includes(normCity));
        });
      const byCity = byCityInDept || byCityAny;
      if (byCity) {
        return {
          municipality: byCity,
          coverageScope: "local",
          coverageLabel: `Zona local: ${byCity.municipality}, ${byCity.department} (DANE ${byCity.daneCode})`,
          periodLabel,
          matchedDepartment: byCity.department,
          matchedRegion: byCity.region,
        };
      }
    }

    // 3. Cascada a promedio departamental / regional
    if (normDept) {
      const deptItems = catalog.filter(
        (m) =>
          normalizeText(m.department) === normDept ||
          normalizeText(m.department).includes(normDept),
      );
      if (deptItems.length > 0) {
        const rep = deptItems[0];
        const profile = averageMunicipalities(
          deptItems,
          `Promedio ${rep.department}`,
          rep.department,
          rep.region,
          catalog,
        );
        return {
          municipality: profile,
          coverageScope: "regional",
          coverageLabel: `Promedio regional: ${rep.department} · Región ${rep.region} (${periodLabel})`,
          periodLabel,
          matchedDepartment: rep.department,
          matchedRegion: rep.region,
        };
      }

      const regionItems = catalog.filter((m) =>
        normalizeText(m.region).includes(normDept),
      );
      if (regionItems.length > 0) {
        const rep = regionItems[0];
        const profile = averageMunicipalities(
          regionItems,
          `Promedio Región ${rep.region}`,
          rep.department,
          rep.region,
          catalog,
        );
        return {
          municipality: profile,
          coverageScope: "regional",
          coverageLabel: `Promedio regional: Región ${rep.region} (${periodLabel})`,
          periodLabel,
          matchedDepartment: rep.department,
          matchedRegion: rep.region,
        };
      }
    }
  }

  // 4. Promedio nacional del último periodo disponible
  const nationalProfile = averageMunicipalities(
    catalog,
    "Promedio Nacional Colombia",
    "Promedio Nacional",
    "Andina",
    catalog,
  );
  nationalProfile.daneCode = "00000";
  nationalProfile.departmentCode = "00";
  nationalProfile.nearestMarketHub = "Consolidado Nacional SIPSA (DANE)";

  return {
    municipality: nationalProfile,
    coverageScope: "nacional",
    coverageLabel: `Promedio nacional Colombia (${periodLabel})`,
    periodLabel,
    matchedDepartment: "Promedio Nacional",
    matchedRegion: "Nacional",
  };
}
