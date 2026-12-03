import { createHmac, randomBytes } from "node:crypto";
import type { PricingPlanKey } from "@/lib/pricing/types";

export interface BuildIwagranjaFormacionSsoInput {
  userId: string;
  username: string;
  name?: string | null;
  planKey?: PricingPlanKey;
  isPaidActive?: boolean;
  redirectTo?: string;
  publicBaseUrl?: string;
  secret?: string;
  nowMs?: number;
}

function sanitizeInternalRedirect(raw?: string | null, fallback = "/mi-aprendizaje"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}

/** Resuelve un correo canónico para SSO de Formación aunque el usuario inicie con username plano. */
export function resolveFormacionStudentEmail(user: { id: string; username: string }): string {
  const cleanUser = String(user.username || "").trim().toLowerCase();
  if (cleanUser.includes("@") && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanUser)) {
    return cleanUser;
  }
  const handle = cleanUser.replace(/[^a-z0-9._-]/g, "") || "productor";
  const shortId = String(user.id || "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 8)
    .toLowerCase();
  return `${handle}.${shortId || "usr"}@iwagranja.iwage.co`;
}

export function resolveFormacionEntitlements(
  planKey: PricingPlanKey = "free",
  isPaidActive = false,
): string[] {
  const ents = ["iwagranja:member", `iwagranja:plan:${planKey}`];
  if (isPaidActive) {
    ents.push("iwagranja:paid");
  }
  return ents;
}

export function buildIwagranjaFormacionSsoUrl(input: BuildIwagranjaFormacionSsoInput): string {
  const publicBaseUrl = (
    input.publicBaseUrl ??
    process.env.FORMACION_PUBLIC_URL ??
    "https://formacion.iwage.co"
  ).replace(/\/+$/, "");
  const secret = (input.secret ?? process.env.FORMACION_IWAGRANJA_SSO_SECRET ?? "").trim();
  const redirectTo = sanitizeInternalRedirect(input.redirectTo, "/mi-aprendizaje");

  if (!secret) {
    return `${publicBaseUrl}${redirectTo}`;
  }

  const email = resolveFormacionStudentEmail({ id: input.userId, username: input.username });
  const nowSec = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const payloadObj = {
    email,
    nombre: (input.name || "").trim() || input.username || email.split("@")[0],
    nonce: randomBytes(12).toString("hex"),
    source: "iwagranja",
    iwagranjaUserId: input.userId,
    entitlements: resolveFormacionEntitlements(input.planKey ?? "free", Boolean(input.isPaidActive)),
    redirectTo,
    exp: nowSec + 60,
  };

  const encoded = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${publicBaseUrl}/auth/sso?source=iwagranja&payload=${encodeURIComponent(encoded)}&sig=${encodeURIComponent(sig)}`;
}
