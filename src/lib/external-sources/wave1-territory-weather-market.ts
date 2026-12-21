import { checkEggStorageTelemetry } from "@/lib/ntc1240";
import {
  getEggStorageThresholds,
  getConfiguredNumbers,
  MissingMasterSettingsError,
  getExternalSyncConfig,
  getSettings,
  updateSettings,
} from "@/lib/settings";
import {
  fetchJsonWithTimeout,
  fetchSipsaCityPricesWithTimeout,
  saveExternalObservations,
  getExternalSnapshot,
  isSnapshotExpired,
  saveExternalSnapshot,
  type StoredExternalSnapshot,
} from "./snapshot-store";
import { createHash } from "node:crypto";
import { fetchLatestSipsaDailyWorkbook, parseSipsaDailyWorkbook } from "./wave6-dane-files";

import {
  COLOMBIA_DEPARTMENTS,
  COLOMBIA_DIVIPOLA_CATALOG,
  getMunicipalitiesByDepartment,
  resolveDivipolaMunicipality,
  resolveZoneWithFallback,
  type DivipolaMunicipality,
  type ZoneCoverageScope,
  type ZoneResolutionResult,
} from "@/lib/divipola-catalog";
import {
  getDivipolaSnapshot,
  resolveDivipolaMunicipalityAsync,
  resolveZoneWithFallbackAsync,
} from "@/lib/divipola-catalog-repository";

export {
  COLOMBIA_DEPARTMENTS,
  COLOMBIA_DIVIPOLA_CATALOG,
  getMunicipalitiesByDepartment,
  resolveDivipolaMunicipality,
  resolveZoneWithFallback,
  type DivipolaMunicipality,
  type ZoneCoverageScope,
  type ZoneResolutionResult,
};

export interface FarmZoneSnapshotRef {
  country: string;
  department: string;
  city: string;
  daneCode: string;
}

export interface WeatherForecastDay {
  date: string;
  maxTempC: number;
  minTempC: number;
  humidityPct: number;
  maxIth: number;
  precipitationMm: number | null;
}

export interface WeatherSnapshotPayload extends Record<string, unknown> {
  latitude: number;
  longitude: number;
  altitudeMeters: number;
  locationLabel: string;
  coverageScope: ZoneCoverageScope;
  coverageLabel: string;
  periodLabel: string;
  configuredFarmZone: FarmZoneSnapshotRef;
  currentTempC: number | null;
  currentHumidityPct: number | null;
  apparentTempC: number | null;
  windSpeedKmh: number | null;
  precipitationMm: number | null;
  currentIth: number | null;
  thermalStressLevel: "confort" | "alerta_moderada" | "estres_severo" | "riesgo_frio" | "pendiente";
  feedIntakeFactor: number;
  feedIntakeNote: string;
  ntc1240StorageRisk: {
    outOfRange: boolean;
    reason: string | null;
  };
  forecast: WeatherForecastDay[];
  recommendation: string;
}

export interface DivipolaSnapshotPayload extends Record<string, unknown> {
  selected: DivipolaMunicipality;
  coverageScope: ZoneCoverageScope;
  coverageLabel: string;
  periodLabel: string;
  configuredFarmZone: FarmZoneSnapshotRef;
  officialMatch: {
    cod_mpio?: string;
    nom_mpio?: string;
    dpto?: string;
    latitud?: string;
    longitud?: string;
  } | null;
  catalogCount: number;
}

export interface RegionalMarketBenchmarkRow {
  recordId: string;
  productCode: string;
  product: string;
  city: string;
  capturedAt: string;
  averagePriceCop: number;
  unit: string | null;
}

export interface MarketPricesPayload extends Record<string, unknown> {
  schemaVersion: number;
  regionDepartment: string;
  sourceStatus: { sipsa: "ok" | "fallback"; trm: "ok" | "fallback" };
  coverageScope: ZoneCoverageScope;
  coverageLabel: string;
  periodLabel: string;
  configuredFarmZone: FarmZoneSnapshotRef;
  trmCopPerUsd: number;
  trmDate: string;
  eggs: {
    jumboUnitCop: number;
    aaaUnitCop: number;
    aaUnitCop: number;
    aUnitCop: number;
    bUnitCop: number;
    aaTray30Cop: number;
    quailEggUnitCop: number;
  };
  meat: {
    polloCanalKgCop: number;
    polloPieKgCop: number;
    gallinaDescarteUnitCop: number;
    patoCanalKgCop: number;
    conejoCanalKgCop: number;
    cuyPieUnitCop: number;
    cuyCanalKgCop: number;
  };
  feed: {
    maizAmarilloKgCop: number;
    tortaSoyaKgCop: number;
    concentrado40KgBagCop: number;
    concentradoKgCop: number;
  };
  selectedZonePrices: {
    eggAaCopUnit: number;
    eggACopUnit: number;
    broilerLiveCopKg: number;
    broilerCarcassCopKg: number;
    cullHenCopUnit: number;
    rabbitCopKg: number;
    quailEggCopUnit: number;
    cornYellowCopKg: number;
    soybeanMealCopKg: number;
    balancedFeed40KgCop: number;
  };
  regionalPrices: RegionalMarketBenchmarkRow[];
  sipsaSampleRows: RegionalMarketBenchmarkRow[];
  note: string;
}

function normalizeText(value: string | null | undefined): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function buildFarmZoneRef(settings: Record<string, string>): FarmZoneSnapshotRef {
  return {
    country: (settings["farm.country"] || "Colombia").trim(),
    department: (settings["farm.department"] || "").trim(),
    city: (settings["farm.city"] || "").trim(),
    daneCode: (settings["farm.dane_municipality_code"] || "").trim(),
  };
}

function isSameFarmZone(a?: Partial<FarmZoneSnapshotRef> | null, b?: FarmZoneSnapshotRef | null): boolean {
  if (!a || !b) return false;
  return (
    normalizeText(a.country) === normalizeText(b.country) &&
    normalizeText(a.department) === normalizeText(b.department) &&
    normalizeText(a.city) === normalizeText(b.city) &&
    normalizeText(a.daneCode) === normalizeText(b.daneCode)
  );
}

export function computeIthIndex(tempC: number, humidityPct: number): number {
  const hr = Math.max(0, Math.min(100, humidityPct));
  const ith = 1.8 * tempC + 32 - (0.55 - 0.0055 * hr) * (1.8 * tempC - 26);
  return Number(ith.toFixed(2));
}

export async function classifyThermalStress(tempC: number, ith: number): Promise<{
  level: WeatherSnapshotPayload["thermalStressLevel"];
  feedIntakeFactor: number;
  feedIntakeNote: string;
  recommendation: string;
}> {
  const settings = await getConfiguredNumbers([
    "sensors.ith_critical", "sensors.ith_warning",
    "feeding.heat_severe_temp_c", "feeding.heat_warning_temp_c", "feeding.cold_warning_temp_c",
    "feeding.heat_severe_intake_pct", "feeding.heat_warning_intake_pct", "feeding.cold_intake_pct",
  ]);
  const atLeast = (value: number, threshold: number | null) => threshold !== null && value >= threshold;
  const notify = (level: WeatherSnapshotPayload["thermalStressLevel"], intakePct: number | null, recommendation: string) => ({
    level,
    feedIntakeFactor: intakePct === null ? 1 : intakePct / 100,
    feedIntakeNote: intakePct === null ? "Ajuste de ración pendiente de confirmar." : `Ración estimada al ${intakePct}% del consumo base.`,
    recommendation,
  });
  if (atLeast(ith, settings["sensors.ith_critical"]) || atLeast(tempC, settings["feeding.heat_severe_temp_c"])) {
    return notify("estres_severo", settings["feeding.heat_severe_intake_pct"], "Revisa ventilación y disponibilidad de agua.");
  }
  if (atLeast(ith, settings["sensors.ith_warning"]) || atLeast(tempC, settings["feeding.heat_warning_temp_c"])) {
    return notify("alerta_moderada", settings["feeding.heat_warning_intake_pct"], "Monitorea jadeo y revisa la temperatura del alojamiento.");
  }
  const cold = settings["feeding.cold_warning_temp_c"];
  if (cold !== null && tempC < cold) {
    return notify("riesgo_frio", settings["feeding.cold_intake_pct"], "Revisa la protección contra frío y corrientes de aire.");
  }
  return {
    level: Object.values(settings).some((value) => value === null) ? "pendiente" : "confort",
    feedIntakeFactor: 1,
    feedIntakeNote: Object.values(settings).some((value) => value === null)
      ? "Se conserva la ración base mientras se confirman los parámetros de clima." : "Se conserva la ración base.",
    recommendation: "Revisa las condiciones de alojamiento según las mediciones locales.",
  };
}

export async function syncDivipolaSnapshot(
  options?: { forceRefresh?: boolean; query?: string | null },
): Promise<StoredExternalSnapshot<DivipolaSnapshotPayload>> {
  const settings = await getSettings();
  const configuredFarmZone = buildFarmZoneRef(settings);
  const query = options?.query?.trim() || null;

  const zone = query
    ? await resolveZoneWithFallbackAsync({
      daneCode: /^\d+$/.test(query) ? query : undefined,
      city: /^\d+$/.test(query) ? undefined : query,
    })
    : await resolveZoneWithFallbackAsync(configuredFarmZone);

  const selected = zone.municipality;
  const existing = await getExternalSnapshot<DivipolaSnapshotPayload>("divipola_dane");

    if (
      !options?.forceRefresh &&
      !query &&
      existing &&
      !isSnapshotExpired(existing) &&
      isSameFarmZone(existing.payload.configuredFarmZone, configuredFarmZone) &&
      existing.payload.selected?.daneCode === selected.daneCode
    ) {
      return existing;
    }

    const syncConfig = await getExternalSyncConfig();
    const apiUrl = `https://www.datos.gov.co/resource/gdxc-w37w.json?cod_mpio=${encodeURIComponent(selected.daneCode)}&$limit=1`;

    let officialMatch: DivipolaSnapshotPayload["officialMatch"] = null;
    let status: "ok" | "fallback" = "fallback";
    let lastError: string | null = null;

      if (syncConfig.syncEnabled && selected.daneCode !== "00000") {
        const res = await fetchJsonWithTimeout<Array<{
          cod_mpio?: string;
          nom_mpio?: string;
          dpto?: string;
          latitud?: string;
          longitud?: string;
        }>>(apiUrl, 3500);
        if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
          officialMatch = res.data[0];
          status = "ok";
        } else if (!res.ok) {
          lastError = res.error;
        }
      }

      const payload: DivipolaSnapshotPayload = {
        selected,
        coverageScope: zone.coverageScope,
        coverageLabel: zone.coverageLabel,
        periodLabel: zone.periodLabel,
        configuredFarmZone,
        officialMatch,
        catalogCount: (await getDivipolaSnapshot()).municipalities.length,
      };

      return saveExternalSnapshot({
        sourceKey: "divipola_dane",
        wave: 1,
        status,
        providerName: "DANE DIVIPOLA (datos.gov.co)",
        sourceUrl: "https://www.datos.gov.co/resource/gdxc-w37w.json",
        payload,
        summary: `${zone.coverageLabel} · ${selected.altitudeMeters} msnm · Piso ${selected.thermalFloor}`,
        ttlHours: 24 * 14,
        lastError,
      });
    }

    export async function applyDivipolaToFarmSettings(daneCode: string, userId?: string | null) {
      const municipality = await resolveDivipolaMunicipalityAsync(daneCode);
      await updateSettings(
        [
          { key: "farm.country", value: "Colombia" },
          { key: "farm.department", value: municipality.department },
          { key: "farm.city", value: municipality.municipality },
          { key: "farm.dane_municipality_code", value: municipality.daneCode },
          { key: "farm.latitude", value: String(municipality.latitude) },
          { key: "farm.longitude", value: String(municipality.longitude) },
          { key: "farm.altitude_meters", value: String(municipality.altitudeMeters) },
        ],
        userId,
      );
      const divipola = await syncDivipolaSnapshot({ forceRefresh: true, query: municipality.daneCode });
      const weather = await syncWeatherSnapshot({ forceRefresh: true });
      const market = await syncMarketPricesSnapshot({ forceRefresh: true });
      return { municipality, divipola, weather, market };
    }

    export async function syncWeatherSnapshot(
      options?: { forceRefresh?: boolean },
    ): Promise<StoredExternalSnapshot<WeatherSnapshotPayload>> {
      const [settings, syncConfig, storageThresholds, existing] = await Promise.all([
        getSettings(),
        getExternalSyncConfig(),
        getEggStorageThresholds(),
        getExternalSnapshot<WeatherSnapshotPayload>("open_meteo"),
      ]);
      const configuredFarmZone = buildFarmZoneRef(settings);

        if (
          !options?.forceRefresh &&
          existing &&
          !isSnapshotExpired(existing) &&
          (existing.status === "ok" || existing.payload.currentTempC === null) &&
          isSameFarmZone(existing.payload.configuredFarmZone, configuredFarmZone)
        ) {
          return existing;
        }

        if (syncConfig.weatherTtlHours === null) {
          throw new MissingMasterSettingsError(["external.weather_ttl_hours"]);
        }
        const zone = await resolveZoneWithFallbackAsync(configuredFarmZone);
        const fallbackMuni = zone.municipality;
        const latNum = Number(settings["farm.latitude"]);
        const lonNum = Number(settings["farm.longitude"]);
        const altNum = Number(settings["farm.altitude_meters"]);

        const latitude =
          zone.coverageScope === "local" && Number.isFinite(latNum) && settings["farm.latitude"]
            ? latNum
            : fallbackMuni.latitude;
        const longitude =
          zone.coverageScope === "local" && Number.isFinite(lonNum) && settings["farm.longitude"]
            ? lonNum
            : fallbackMuni.longitude;
        const altitudeMeters =
          zone.coverageScope === "local" && Number.isFinite(altNum) && settings["farm.altitude_meters"]
            ? altNum
            : fallbackMuni.altitudeMeters;
        const locationLabel =
          zone.coverageScope === "local"
            ? `${fallbackMuni.municipality}, ${fallbackMuni.department}`
            : zone.coverageLabel;

        const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,precipitation_sum&timezone=America%2FBogota&forecast_days=7`;

        interface OpenMeteoResp {
          current?: {
            temperature_2m?: number;
            relative_humidity_2m?: number;
            apparent_temperature?: number;
            precipitation?: number;
            wind_speed_10m?: number;
          };
          daily?: {
            time?: string[];
            temperature_2m_max?: number[];
            temperature_2m_min?: number[];
            relative_humidity_2m_mean?: number[];
            precipitation_sum?: number[];
          };
        }

        let status: "ok" | "fallback" = "fallback";
        let lastError: string | null = null;
        let meteo: OpenMeteoResp | null = null;

        if (syncConfig.syncEnabled) {
          const res = await fetchJsonWithTimeout<OpenMeteoResp>(url, 4000);
          if (res.ok && res.data?.current?.temperature_2m != null) {
            meteo = res.data;
            status = "ok";
          } else if (!res.ok) {
            lastError = res.error;
          }
        }

        const currentTempC = meteo?.current?.temperature_2m ?? null;
        const currentHumidityPct = meteo?.current?.relative_humidity_2m ?? null;
        const apparentTempC = meteo?.current?.apparent_temperature ?? null;
        const windSpeedKmh = meteo?.current?.wind_speed_10m ?? null;
        const precipitationMm = meteo?.current?.precipitation ?? null;
        const currentIth = currentTempC !== null && currentHumidityPct !== null
          ? computeIthIndex(currentTempC, currentHumidityPct) : null;
        const stress = currentTempC !== null && currentIth !== null
          ? await classifyThermalStress(currentTempC, currentIth)
          : {
            level: "pendiente" as const, feedIntakeFactor: 1,
            feedIntakeNote: "Se conserva la ración base hasta recibir datos de clima.",
            recommendation: "Lectura de clima pendiente.",
          };
        const daily = meteo?.daily;
        const forecast: WeatherForecastDay[] = (daily?.time ?? []).flatMap((date, index) => {
          const maxTempC = daily?.temperature_2m_max?.[index];
          const minTempC = daily?.temperature_2m_min?.[index];
          const humidityPct = daily?.relative_humidity_2m_mean?.[index];
          if (maxTempC == null || minTempC == null || humidityPct == null) return [];
          return [{
            date, maxTempC, minTempC, humidityPct,
            maxIth: computeIthIndex(maxTempC, humidityPct),
            precipitationMm: daily?.precipitation_sum?.[index] ?? null,
          }];
        });

        const ntcReasons = currentTempC !== null && currentHumidityPct !== null
          ? checkEggStorageTelemetry(currentTempC, currentHumidityPct, storageThresholds) : [];
        const outOfRange = ntcReasons.length > 0;

        const payload: WeatherSnapshotPayload = {
          latitude,
          longitude,
          altitudeMeters,
          locationLabel,
          coverageScope: zone.coverageScope,
          coverageLabel: zone.coverageLabel,
          periodLabel: zone.periodLabel,
          configuredFarmZone,
          currentTempC,
          currentHumidityPct,
          apparentTempC,
          windSpeedKmh,
          precipitationMm,
          currentIth,
          thermalStressLevel: stress.level,
          feedIntakeFactor: stress.feedIntakeFactor,
          feedIntakeNote: stress.feedIntakeNote,
          ntc1240StorageRisk: {
            outOfRange,
            reason: ntcReasons.length > 0 ? ntcReasons.join(" · ") : null,
          },
          forecast,
          recommendation: stress.recommendation,
        };

        return saveExternalSnapshot({
          sourceKey: "open_meteo",
          wave: 1,
          status,
          providerName: status === "ok" ? "Open-Meteo Forecast API" : "Open-Meteo (sin lectura disponible)",
          sourceUrl: "https://api.open-meteo.com/v1/forecast",
          payload,
          summary: currentTempC === null ? `${zone.coverageLabel} · Clima pendiente`
            : `${zone.coverageLabel}: ${currentTempC}°C · HR ${currentHumidityPct ?? "—"}% · ITH ${currentIth ?? "—"} (${stress.level})`,
          ttlHours: syncConfig.weatherTtlHours,
          lastError,
        });
      }

        export async function syncMarketPricesSnapshot(
          options?: { forceRefresh?: boolean },
        ): Promise<StoredExternalSnapshot<MarketPricesPayload>> {
          const [settings, syncConfig, existing] = await Promise.all([
            getSettings(),
            getExternalSyncConfig(),
            getExternalSnapshot<MarketPricesPayload>("dane_sipsa_trm"),
          ]);
          const configuredFarmZone = buildFarmZoneRef(settings);
          if (
            !options?.forceRefresh &&
            existing &&
            existing.payload.schemaVersion === 2 &&
            !isSnapshotExpired(existing) &&
            isSameFarmZone(existing.payload.configuredFarmZone, configuredFarmZone)
          ) {
            return existing;
          }
          if (syncConfig.marketTtlHours === null) {
            throw new MissingMasterSettingsError(["external.market_ttl_hours"]);
          }

          const endpoint = process.env.SIPSA_SOAP_URL || "http://appweb.dane.gov.co:9001/sipsaWS/SrvSipsaUpraBeanService";
          const trmUrl = "https://www.datos.gov.co/resource/32sa-8pi3.json?$limit=1&$order=vigenciadesde%20DESC";
          const zone = await resolveZoneWithFallbackAsync({ ...configuredFarmZone, periodLabel: "Último dato SIPSA disponible" });
          const errors: string[] = [];
          let observations: RegionalMarketBenchmarkRow[] = [];
          let sipsaOk = false;
          let trmCopPerUsd = 0;
          let trmDate = "";
          let trmOk = false;
          let sipsaProviderName = "DANE SIPSA vía servicio web";
          let sipsaSourceUrl = endpoint;

          if (syncConfig.syncEnabled) {
            const [sipsaRes, trmRes] = await Promise.all([
              fetchSipsaCityPricesWithTimeout(endpoint, 10000),
              fetchJsonWithTimeout<Array<{ valor?: string; vigenciadesde?: string }>>(trmUrl, 12000),
            ]);
            if (sipsaRes.ok && sipsaRes.data.length > 0) {
              sipsaOk = true;
              observations = sipsaRes.data
                .sort((a, b) => Date.parse(b.capturedAt) - Date.parse(a.capturedAt))
                .slice(0, 1000)
                .map((row) => ({
                  recordId: row.recordId,
                  productCode: row.productCode,
                  product: row.product,
                  city: row.city,
                  capturedAt: row.capturedAt,
                  averagePriceCop: row.averagePriceCop,
                  unit: null,
                }));
              await saveExternalObservations(
                sipsaRes.data.map((row) => ({
                  sourceKey: "dane_sipsa_trm",
                  observationKey: `sipsa-${row.recordId}`,
                  observedAt: new Date(row.capturedAt),
                  value: row.averagePriceCop,
                  unit: null,
                  providerName: "DANE SIPSA, promedio de precio por ciudad",
                  sourceUrl: endpoint,
                  dimensions: { city: row.city, product: row.product, productCode: row.productCode },
                  metadata: { createdAt: row.createdAt },
                })),
              );
            } else {
              const apiError = sipsaRes.ok ? "SIPSA respondió sin observaciones utilizables" : sipsaRes.error;
              try {
                const publication = await fetchLatestSipsaDailyWorkbook();
                const dailyObservations = parseSipsaDailyWorkbook(publication.bytes);
                const fileName = decodeURIComponent(new URL(publication.url).pathname.split("/").at(-1) || "anexo.xlsx");
                const checksumSha256 = createHash("sha256").update(publication.bytes).digest("hex");
                await saveExternalObservations(dailyObservations.map((row) => ({
                  sourceKey: "dane_sipsa_trm",
                  observationKey: `sipsa-p-${createHash("sha256").update(JSON.stringify([row.period, row.market, row.product])).digest("hex")}`,
                  observedAt: new Date(`${row.period}T00:00:00.000Z`),
                  value: row.priceCopKg,
                  unit: "COP/kg",
                  providerName: "DANE SIPSA-P · boletín diario XLSX",
                  sourceUrl: publication.url,
                  dimensions: {
                    period: row.period,
                    market: row.market,
                    product: row.product,
                    category: row.category,
                    variationRatio: row.variationRatio,
                    sourceType: "SIPSA-P",
                  },
                  metadata: { sourceFile: fileName, checksumSha256, parserVersion: "dane-openxml-v1" },
                })));
                sipsaOk = true;
                observations = dailyObservations.slice(0, 1000).map((row) => ({
                  recordId: `sipsa-p-${row.period}-${row.market}-${row.product}`,
                  productCode: "",
                  product: row.product,
                  city: row.market,
                  capturedAt: `${row.period}T00:00:00.000Z`,
                  averagePriceCop: row.priceCopKg,
                  unit: "COP/kg",
                }));
                sipsaProviderName = "DANE SIPSA-P · boletín diario oficial XLSX";
                sipsaSourceUrl = publication.url;
              } catch (fileError) {
                const message = fileError instanceof Error ? fileError.message : "error desconocido al procesar el XLSX";
                errors.push(`SIPSA API: ${apiError}; archivo oficial: ${message}`);
              }
            }

            if (trmRes.ok && Array.isArray(trmRes.data) && trmRes.data[0]?.valor) {
              const parsedTrm = Number(trmRes.data[0].valor);
              if (Number.isFinite(parsedTrm) && parsedTrm > 1000) {
                trmCopPerUsd = Number(parsedTrm.toFixed(2));
                trmDate = String(trmRes.data[0].vigenciadesde || "").slice(0, 10);
                trmOk = Boolean(trmDate);
                if (trmOk) {
                  await saveExternalObservations([{
                    sourceKey: "dane_sipsa_trm",
                    observationKey: `trm-${trmDate}`,
                    observedAt: new Date(trmDate),
                    value: trmCopPerUsd,
                    unit: "COP/USD",
                    providerName: "Superintendencia Financiera de Colombia, TRM",
                    sourceUrl: trmUrl,
                    dimensions: { indicator: "TRM" },
                    metadata: {},
                  }]);
                }
              }
            }
            if (!trmOk) errors.push(`TRM: ${trmRes.ok ? "dato ausente o inválido" : trmRes.error}`);
          }

          if (!sipsaOk && existing?.payload.schemaVersion === 2) {
            observations = existing.payload.sipsaSampleRows || [];
          }
          if (!trmOk && existing?.payload.schemaVersion === 2) {
            trmCopPerUsd = existing.payload.trmCopPerUsd || 0;
            trmDate = existing.payload.trmDate || "";
          }

          const capturedDates = observations.map((row) => row.capturedAt.slice(0, 10)).filter(Boolean).sort();
          const periodLabel = capturedDates.at(-1) || "Sin observaciones SIPSA";
          const normalizedCity = normalizeText(configuredFarmZone.city);
          const cityMatch = observations.some((row) => normalizeText(row.city) === normalizedCity && normalizedCity);
          const coverageScope: ZoneCoverageScope = cityMatch ? "local" : "nacional";
          const coverageLabel = cityMatch
            ? `SIPSA por ciudad: ${configuredFarmZone.city} · dato más reciente ${periodLabel}`
            : `Observaciones SIPSA disponibles por ciudad · dato más reciente ${periodLabel}`;
          const emptyPrices = {
            jumboUnitCop: 0, aaaUnitCop: 0, aaUnitCop: 0, aUnitCop: 0, bUnitCop: 0,
            aaTray30Cop: 0, quailEggUnitCop: 0,
          };
          const emptyMeat = {
            polloCanalKgCop: 0, polloPieKgCop: 0, gallinaDescarteUnitCop: 0, patoCanalKgCop: 0,
            conejoCanalKgCop: 0, cuyPieUnitCop: 0, cuyCanalKgCop: 0,
          };
          const emptyFeed = {
            maizAmarilloKgCop: 0, tortaSoyaKgCop: 0, concentrado40KgBagCop: 0, concentradoKgCop: 0,
          };
          const payload: MarketPricesPayload = {
            schemaVersion: 2,
            regionDepartment: configuredFarmZone.department || "Colombia",
            coverageScope,
            coverageLabel,
            periodLabel,
            configuredFarmZone,
            sourceStatus: { sipsa: sipsaOk ? "ok" : "fallback", trm: trmOk ? "ok" : "fallback" },
            trmCopPerUsd,
            trmDate,
            eggs: emptyPrices,
            meat: emptyMeat,
            feed: emptyFeed,
            selectedZonePrices: {
              eggAaCopUnit: 0, eggACopUnit: 0, broilerLiveCopKg: 0, broilerCarcassCopKg: 0,
              cullHenCopUnit: 0, rabbitCopKg: 0, quailEggCopUnit: 0, cornYellowCopKg: 0,
              soybeanMealCopKg: 0, balancedFeed40KgCop: 0,
            },
            regionalPrices: observations,
            sipsaSampleRows: observations,
            note: "SIPSA entrega observaciones de producto y ciudad, pero este servicio no informa unidad comercial ni categoría operativa para todos los productos. Los valores se muestran como observaciones y no se convierten en precios maestros ni se usan como costos calculados. La TRM se consulta por separado.",
          };
          const status = sipsaOk && trmOk ? "ok" : "fallback";
          const summary = `${observations.length} observaciones SIPSA · ${trmOk ? `TRM ${trmDate}: $${trmCopPerUsd.toLocaleString("es-CO")}` : "TRM pendiente"}`;
          return saveExternalSnapshot({
            sourceKey: "dane_sipsa_trm",
            wave: 1,
            status,
            providerName: `${sipsaProviderName} + TRM SFC`,
            sourceUrl: sipsaSourceUrl,
            payload,
            summary,
            ttlHours: syncConfig.marketTtlHours,
            lastError: errors.length > 0 ? errors.join(" | ") : null,
          });
        }
