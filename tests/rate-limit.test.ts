import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildRateLimitKey,
  consumeRateLimitWithClient,
  getClientIp,
  rateLimitResponse,
  resetRateLimits,
} from "@/lib/rate-limit";

const TEST_SECRET = "a".repeat(64);

afterEach(() => {
  vi.unstubAllEnvs();
  resetRateLimits();
});

describe("distributed rate limit", () => {
  it("shares an atomic counter between independent clients and preserves the TTL window", async () => {
    const buckets = new Map<string, { count: number; expiresAt: number }>();
    const client = {
      async eval(_script: string, options: { keys: string[]; arguments: string[] }) {
        const now = Date.now();
        const key = options.keys[0];
        const windowMs = Number(options.arguments[0]);
        const previous = buckets.get(key);
        const bucket = previous && previous.expiresAt > now
          ? { count: previous.count + 1, expiresAt: previous.expiresAt }
          : { count: 1, expiresAt: now + windowMs };
        buckets.set(key, bucket);
        return [bucket.count, bucket.expiresAt - now];
      },
    };
    const firstInstance = { eval: client.eval.bind(client) };
    const secondInstance = { eval: client.eval.bind(client) };

    expect((await consumeRateLimitWithClient(firstInstance, "shared-test", "token-1", 60_000, 2, TEST_SECRET)).limited).toBe(false);
    expect((await consumeRateLimitWithClient(secondInstance, "shared-test", "token-1", 60_000, 2, TEST_SECRET)).limited).toBe(false);
    const blocked = await consumeRateLimitWithClient(firstInstance, "shared-test", "token-1", 60_000, 2, TEST_SECRET);
    expect(blocked.limited).toBe(true);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("returns 429 with Retry-After after the configured request limit", async () => {
    resetRateLimits("unit-http");
    const req = new Request("http://localhost/test", {
      headers: { "x-enforce-rate-limit": "1", "x-test-client-ip": "203.0.113.5" },
    });
    const options = { namespace: "unit-http", windowMs: 60_000, maxAttempts: 1 };
    expect(await rateLimitResponse(req, options)).toBeNull();
    const response = await rateLimitResponse(req, options);
    expect(response?.status).toBe(429);
    expect(Number(response?.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("rejects a spoofed client IP in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TRUSTED_PROXY_SHARED_SECRET", TEST_SECRET);
    const req = new Request("http://localhost/test", { headers: { "x-forwarded-for": "203.0.113.99" } });
    expect(() => getClientIp(req)).toThrow();
    const response = await rateLimitResponse(req, { namespace: "unit-spoof", maxAttempts: 2 });
    expect(response?.status).toBe(503);
  });

  it("fails closed when the distributed store is not configured", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RATE_LIMIT_HMAC_SECRET", TEST_SECRET);
    vi.stubEnv("RATE_LIMIT_REDIS_HOST", "");
    vi.stubEnv("RATE_LIMIT_REDIS_PASSWORD", "");
    const req = new Request("http://localhost/test");
    const response = await rateLimitResponse(req, { namespace: "unit-store", key: "account-1" });
    expect(response?.status).toBe(503);
    expect(response?.headers.get("Retry-After")).toBe("60");
  });

  it("keeps user identifiers out of Redis keys", () => {
    const key = buildRateLimitKey("recover-user", "farm-1:person@example.com", TEST_SECRET);
    expect(key).not.toContain("person@example.com");
    expect(key).toMatch(/^iwagranja:rl:v1:recover-user:[a-f0-9]{64}$/);
  });
});
