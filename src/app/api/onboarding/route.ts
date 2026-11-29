import { NextRequest, NextResponse } from "next/server";
import { withApiHandler, safeParseJson } from "@/lib/api-handler";
import { requirePermission } from "@/lib/rbac-server";
import { getSessionUser } from "@/lib/auth";
import { resolveZoneWithFallback } from "@/lib/divipola-catalog";
import { updateSettings } from "@/lib/settings";
import {
  syncDivipolaSnapshot,
  syncMarketPricesSnapshot,
  syncWeatherSnapshot,
} from "@/lib/external-sources/wave1-territory-weather-market";
import { syncIcaVademecumAndAlertsSnapshot } from "@/lib/external-sources/wave2-standards-sanitary-ica";
import {
  executeDay1Setup,
  getProgressiveOnboardingState,
  normalizeStarterUnits,
  PurposeVersionConflictError,
  updatePersonalPurposeProfile,
  updateProgressiveOnboardingState,
  type Day1SetupPayload,
} from "@/lib/onboarding-server";
import {
  PROGRESSIVE_UNLOCKABLE_KEYS,
  normalizeFarmPurposes,
  parseDay1StarterCsv,
  type FarmPurposeKey,
  type ProducerScale,
  type ProgressiveUnlockableFlagKey,
} from "@/lib/onboarding";

export const dynamic = "force-dynamic";

/** GET /api/onboarding — estado de escala, feature flags, conteos vivos, auto-triggers e historial. */
export const GET = withApiHandler(async () => {
  const user = await getSessionUser();
  const state = await getProgressiveOnboardingState({
    evaluateTriggers: true,
    userId: user?.id ?? null,
  });
  return NextResponse.json(state);
});

/** PATCH /api/onboarding — cambio de escala, toggle manual de flag o solicitud de reportes formales. */
export const PATCH = withApiHandler(async (req: NextRequest) => {
  const body = await safeParseJson(req);
  const user = await getSessionUser();
  if (!user?.id) {
    return NextResponse.json({ error: "Se requiere una sesión autenticada." }, { status: 401 });
  }

  if (Object.prototype.hasOwnProperty.call(body, "projectPurposes") ||
      Object.prototype.hasOwnProperty.call(body, "acceptedSharedPurposes")) {
    return NextResponse.json({
      error: "Los propósitos y consentimientos de proyecto están deshabilitados hasta contar con un proyecto verificable y aceptación atribuible.",
      code: "PROJECT_CONSENT_SOURCE_UNAVAILABLE",
    }, { status: 409 });
  }

  const hasPersonalPurpose = Object.prototype.hasOwnProperty.call(body, "purposes") ||
    Object.prototype.hasOwnProperty.call(body, "primaryPurpose");
  if (hasPersonalPurpose) {
    const otherConfigKeys = [
      "scale", "toggleFlag", "solicitaReporteFormal", "onboardingCompleted",
      "wizardDismissed", "selectedSpecies",
    ];
    if (otherConfigKeys.some((key) => Object.prototype.hasOwnProperty.call(body, key))) {
      return NextResponse.json({
        error: "Guarda el propósito personal separado de los cambios de configuración de la granja.",
      }, { status: 400 });
    }
    if (body.purposes !== undefined && !Array.isArray(body.purposes)) {
      return NextResponse.json({ error: "purposes debe ser una lista." }, { status: 400 });
    }
    const expectedPurposeVersion = Number(body.expectedPurposeVersion);
    if (!Number.isInteger(expectedPurposeVersion) || expectedPurposeVersion < 0) {
      return NextResponse.json({
        error: "expectedPurposeVersion es obligatorio y debe ser un entero no negativo.",
      }, { status: 400 });
    }

    try {
      await updatePersonalPurposeProfile({
        purposes: Array.isArray(body.purposes) ? normalizeFarmPurposes(body.purposes) : undefined,
        primaryPurpose:
          body.primaryPurpose !== undefined
            ? body.primaryPurpose ? String(body.primaryPurpose) as FarmPurposeKey : null
            : undefined,
        expectedPurposeVersion,
      }, user.id);
      const updated = await getProgressiveOnboardingState({
        evaluateTriggers: false,
        userId: user.id,
      });
      return NextResponse.json(updated);
    } catch (err) {
      if (err instanceof PurposeVersionConflictError) {
        return NextResponse.json({
          error: err.message,
          code: "PURPOSE_VERSION_CONFLICT",
          currentPurposeVersion: err.currentVersion,
        }, { status: 409 });
      }
      const message = err instanceof Error ? err.message : "Error al guardar el propósito personal";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  }

  const denied = await requirePermission("settings:manage");
  if (denied) return denied;

  const patch: Parameters<typeof updateProgressiveOnboardingState>[0] = {};

  if (body.scale !== undefined) {
    if (body.scale !== "PEQUENO" && body.scale !== "MEDIANO") {
      return NextResponse.json({ error: "Escala inválida. Usa PEQUENO o MEDIANO." }, { status: 400 });
    }
    patch.scale = body.scale as ProducerScale;
  }

  if (body.toggleFlag && typeof body.toggleFlag === "object") {
    const key = String(body.toggleFlag.key || "") as ProgressiveUnlockableFlagKey;
    if (!PROGRESSIVE_UNLOCKABLE_KEYS.includes(key)) {
      return NextResponse.json({ error: `Feature flag desconocido o no modificable: ${key}` }, { status: 400 });
    }
    patch.toggleFlag = {
      key,
      enabled: Boolean(body.toggleFlag.enabled),
      reason: body.toggleFlag.reason ? String(body.toggleFlag.reason) : undefined,
    };
  }

  if (typeof body.solicitaReporteFormal === "boolean") {
    patch.solicitaReporteFormal = body.solicitaReporteFormal;
  }
  if (typeof body.onboardingCompleted === "boolean") {
    patch.onboardingCompleted = body.onboardingCompleted;
  }
  if (typeof body.wizardDismissed === "boolean") {
    patch.wizardDismissed = body.wizardDismissed;
  }
  if (Array.isArray(body.selectedSpecies)) {
    patch.selectedSpecies = body.selectedSpecies.map((species: unknown) => String(species));
  }

  try {
    const updated = await updateProgressiveOnboardingState(patch, user.id);
    return NextResponse.json(updated);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al actualizar onboarding progresivo";
    return NextResponse.json({ error: message }, { status: 400 });
  }
});

/** POST /api/onboarding — ejecuta el Wizard "Día 1 sin Fricción" (formulario o CSV de arranque). */
export const POST = withApiHandler(async (req: NextRequest) => {
  const denied = await requirePermission("settings:manage");
  if (denied) return denied;
  const body = await safeParseJson(req);
  const user = await getSessionUser();

  let unidades = Array.isArray(body.unidades) ? body.unidades : [];
  if (typeof body.csvText === "string" && body.csvText.trim()) {
    const parsed = parseDay1StarterCsv(body.csvText);
    if (parsed.errors.length > 0 && parsed.rows.length === 0) {
      return NextResponse.json({ error: parsed.errors[0], errors: parsed.errors }, { status: 400 });
    }
    unidades = [...unidades, ...normalizeStarterUnits(parsed.rows)];
  }

  const setupPayload: Day1SetupPayload = {
    nombrePredio: String(body.nombrePredio || ""),
    ciudad: body.ciudad ? String(body.ciudad) : "",
    altitudMsnm: body.altitudMsnm === "" || body.altitudMsnm == null ? null : Number(body.altitudMsnm),
    administrador: body.administrador ? String(body.administrador) : "",
    escala: body.escala === "MEDIANO" ? "MEDIANO" : "PEQUENO",
    especies: Array.isArray(body.especies) ? body.especies.map((s: unknown) => String(s)) : ["gallina"],
    fechaInicioOperacion: body.fechaInicioOperacion ? String(body.fechaInicioOperacion) : undefined,
    solicitaReporteFormal: Boolean(body.solicitaReporteFormal),
    unidades,
    bultosConcentrado40kg: body.bultosConcentrado40kg == null ? 0 : Number(body.bultosConcentrado40kg),
    kgConcentradoAdicional: body.kgConcentradoAdicional == null ? 0 : Number(body.kgConcentradoAdicional),
    costoPorBulto40kg: body.costoPorBulto40kg == null ? undefined : Number(body.costoPorBulto40kg),
    nombreAlimentoInicial: body.nombreAlimentoInicial ? String(body.nombreAlimentoInicial) : undefined,
    purposes: Array.isArray(body.purposes) ? normalizeFarmPurposes(body.purposes) : undefined,
    primaryPurpose:
      body.primaryPurpose !== undefined
        ? body.primaryPurpose
          ? (String(body.primaryPurpose) as FarmPurposeKey)
          : null
        : undefined,
    expectedPurposeVersion:
      body.expectedPurposeVersion === undefined ? undefined : Number(body.expectedPurposeVersion),
  };

  try {
    const result = await executeDay1Setup(setupPayload, user?.id ?? null);

    try {
      const zone = resolveZoneWithFallback({
        daneCode: body.daneCode ? String(body.daneCode) : undefined,
        city: setupPayload.ciudad,
        department: body.departamento ? String(body.departamento) : undefined,
      });
      if (zone.coverageScope === "local") {
        await updateSettings(
          [
            { key: "farm.country", value: "Colombia" },
            { key: "farm.department", value: zone.municipality.department },
            { key: "farm.city", value: zone.municipality.municipality },
            { key: "farm.dane_municipality_code", value: zone.municipality.daneCode },
            { key: "farm.latitude", value: String(zone.municipality.latitude) },
            { key: "farm.longitude", value: String(zone.municipality.longitude) },
            ...(setupPayload.altitudMsnm == null
              ? [{ key: "farm.altitude_meters", value: String(zone.municipality.altitudeMeters) }]
              : []),
          ],
          user?.id ?? null,
        );
      } else if (body.departamento) {
        await updateSettings(
          [{ key: "farm.department", value: String(body.departamento) }],
          user?.id ?? null,
        );
      }
      await Promise.allSettled([
        syncDivipolaSnapshot({ forceRefresh: true }),
        syncWeatherSnapshot({ forceRefresh: true }),
        syncMarketPricesSnapshot({ forceRefresh: true }),
        syncIcaVademecumAndAlertsSnapshot({ forceRefresh: true }),
      ]);
    } catch {
      // No bloquear arranque Día 1 si la sincronización externa falla
    }

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al completar arranque Día 1";
    if (err instanceof PurposeVersionConflictError) {
      return NextResponse.json({
        error: message,
        code: "PURPOSE_VERSION_CONFLICT",
        currentPurposeVersion: err.currentVersion,
      }, { status: 409 });
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
});

