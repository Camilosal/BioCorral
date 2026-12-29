import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { createClient } from "redis";
import { NextResponse } from "next/server";

export interface RateLimitOptions {
  namespace: string;
  key?: string;
  windowMs?: number;
  maxAttempts?: number;
  message?: string;
  enforceInTests?: boolean;
}

export interface RateLimitDecision {
  limited: boolean;
  retryAfterSeconds: number;
}

interface RedisEvalClient {
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>;
}

export class RateLimitStoreUnavailable extends Error {
  constructor() {
    super("RATE_LIMIT_STORE_UNAVAILABLE");
    this.name = "RateLimitStoreUnavailable";
  }
}

export const RATE_LIMIT_LUA_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[1]))
  ttl = tonumber(ARGV[1])
end
return { count, ttl }
`;

const bucketsForUnitTests = new Map<string, { count: number; expiresAt: number }>();
let rateLimitClient: ReturnType<typeof createClient> | null = null;
let connecting: Promise<ReturnType<typeof createClient>> | null = null;

function constantTimeMatch(supplied: string, expected: string): boolean {
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function normalizeIp(raw: string): string | null {
  const candidate = raw.trim().replace(/^\[|\]$/g, "");
  if (candidate.length > 64 || isIP(candidate) === 0) return null;
  return candidate.toLowerCase();
}

/** In production, only the proxy-authenticated canonical IP header is trusted. */
export function getClientIp(req: Request): string {
  if (process.env.NODE_ENV === "test") {
    const testIp = normalizeIp(req.headers.get("x-test-client-ip") || "");
    if (testIp) return testIp;
    return "127.0.0.1";
  }
  if (process.env.NODE_ENV !== "production") {
    const direct = normalizeIp(req.headers.get("x-real-ip") || "");
    if (direct) return direct;
    const forwarded = (req.headers.get("x-forwarded-for") || "").split(",")[0];
    return normalizeIp(forwarded || "") || "127.0.0.1";
  }

  const expected = process.env.TRUSTED_PROXY_SHARED_SECRET || "";
  const supplied = req.headers.get("x-iwagranja-proxy-auth") || "";
  if (Buffer.byteLength(expected) < 32 || !supplied || !constantTimeMatch(supplied, expected)) {
    throw new RateLimitStoreUnavailable();
  }
  const canonicalIp = normalizeIp(req.headers.get("x-iwagranja-client-ip") || "");
  if (!canonicalIp) throw new RateLimitStoreUnavailable();
  return canonicalIp;
}

export function buildRateLimitKey(namespace: string, identity: string, secret = process.env.RATE_LIMIT_HMAC_SECRET || ""): string {
  if (Buffer.byteLength(secret) < 32 || !/^[a-z0-9][a-z0-9:_-]{0,63}$/i.test(namespace)) {
    throw new RateLimitStoreUnavailable();
  }
  const digest = createHmac("sha256", secret).update(`${namespace}\0${identity}`).digest("hex");
  return `iwagranja:rl:v1:${namespace}:${digest}`;
}

async function getRedisClient(): Promise<ReturnType<typeof createClient>> {
  if (rateLimitClient?.isReady) return rateLimitClient;
  if (connecting) return connecting;

  const host = process.env.RATE_LIMIT_REDIS_HOST || "";
  const port = Number(process.env.RATE_LIMIT_REDIS_PORT || "6379");
  const password = process.env.RATE_LIMIT_REDIS_PASSWORD || "";
  const username = process.env.RATE_LIMIT_REDIS_USERNAME || undefined;
  const tls = process.env.RATE_LIMIT_REDIS_TLS === "true";
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !password) {
    throw new RateLimitStoreUnavailable();
  }

  const client = createClient({
    username,
    password,
    disableOfflineQueue: true,
    socket: {
      host,
      port,
      ...(tls ? { tls: true as const } : {}),
      connectTimeout: 1_000,
      reconnectStrategy: false,
    },
  });
  client.on("error", () => undefined);
  rateLimitClient = client;
  connecting = client.connect().then(() => client).catch(() => {
    if (rateLimitClient === client) rateLimitClient = null;
    connecting = null;
    try { client.destroy(); } catch { /* already closed */ }
    throw new RateLimitStoreUnavailable();
  });
  try {
    const connected = await connecting;
    connecting = null;
    return connected;
  } catch (error) {
    connecting = null;
    throw error;
  }
}

export async function consumeRateLimitWithClient(
  client: RedisEvalClient,
  namespace: string,
  identity: string,
  windowMs: number,
  maxAttempts: number,
  secret = process.env.RATE_LIMIT_HMAC_SECRET || "",
): Promise<RateLimitDecision> {
  if (!Number.isInteger(windowMs) || windowMs < 1 || !Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RateLimitStoreUnavailable();
  }
  const key = buildRateLimitKey(namespace, identity, secret);
  const result = await client.eval(RATE_LIMIT_LUA_SCRIPT, {
    keys: [key],
    arguments: [String(windowMs)],
  });
  if (!Array.isArray(result) || result.length < 2) throw new RateLimitStoreUnavailable();
  const count = Number(result[0]);
  const ttlMs = Number(result[1]);
  if (!Number.isFinite(count) || !Number.isFinite(ttlMs)) throw new RateLimitStoreUnavailable();
  return {
    limited: count > maxAttempts,
    retryAfterSeconds: Math.max(1, Math.ceil(Math.max(0, ttlMs) / 1000)),
  };
}

async function consumeRateLimit(namespace: string, identity: string, windowMs: number, maxAttempts: number): Promise<RateLimitDecision> {
  if (process.env.NODE_ENV === "test") {
    const now = Date.now();
    const key = buildRateLimitKey(namespace, identity, process.env.RATE_LIMIT_HMAC_SECRET || "test-only-rate-limit-secret-00000000000000000000000000000000");
    const current = bucketsForUnitTests.get(key);
    const bucket = current && current.expiresAt > now
      ? { count: current.count + 1, expiresAt: current.expiresAt }
      : { count: 1, expiresAt: now + windowMs };
    bucketsForUnitTests.set(key, bucket);
    return { limited: bucket.count > maxAttempts, retryAfterSeconds: Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000)) };
  }
  // Sin Redis configurado no hay dónde contar. En desarrollo se abre: el buscador de alimentos del formulador
  // y la calculadora pública no pueden depender de un servicio que nadie levanta en una máquina local. En
  // producción `getRedisClient` sigue cortando duro, y allá el host y la clave sí son obligatorios.
  if (process.env.NODE_ENV !== "production" && !process.env.RATE_LIMIT_REDIS_HOST) {
    return { limited: false, retryAfterSeconds: 0 };
  }
  const client = await getRedisClient();
  return consumeRateLimitWithClient(client, namespace, identity, windowMs, maxAttempts);
}

export async function consumeRateLimitForIdentity(
  namespace: string,
  identity: string,
  windowMs: number,
  maxAttempts: number,
): Promise<RateLimitDecision> {
  return consumeRateLimit(namespace, identity, windowMs, maxAttempts);
}

export async function checkRequestRateLimit(req: Request, options: RateLimitOptions): Promise<RateLimitDecision> {
  if (process.env.NODE_ENV === "test" && !options.enforceInTests && req.headers.get("x-enforce-rate-limit") !== "1") {
    return { limited: false, retryAfterSeconds: 0 };
  }
  const identity = options.key ?? getClientIp(req);
  return consumeRateLimit(
    options.namespace,
    identity,
    options.windowMs ?? 15 * 60 * 1000,
    options.maxAttempts ?? 10,
  );
}

/** Returns a 429 or a fail-closed 503; null means the request may continue. */
export async function rateLimitResponse(req: Request, options: RateLimitOptions): Promise<NextResponse | null> {
  try {
    const decision = await checkRequestRateLimit(req, options);
    if (!decision.limited) return null;
    return NextResponse.json(
      { code: "RATE_LIMITED", error: options.message || "Demasiadas solicitudes. Espera y vuelve a intentarlo." },
      { status: 429, headers: { "Retry-After": String(decision.retryAfterSeconds), "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { code: "RATE_LIMIT_UNAVAILABLE", error: "El servicio no puede verificar el límite temporal. Intenta de nuevo en un momento." },
      { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store" } },
    );
  }
}

/** Test-only reset; production counters live only in the distributed store. */
export function resetRateLimits(namespace?: string): void {
  if (!namespace) {
    bucketsForUnitTests.clear();
    return;
  }
  for (const key of bucketsForUnitTests.keys()) {
    if (key.startsWith(`iwagranja:rl:v1:${namespace}:`)) bucketsForUnitTests.delete(key);
  }
}
