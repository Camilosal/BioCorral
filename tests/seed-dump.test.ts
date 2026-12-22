// tests/seed-dump.test.ts
import { describe, it, expect } from "vitest";
import { splitDumpStatements, lit } from "@/lib/db/seed-dump";

describe("splitDumpStatements", () => {
  it("parte por statement-breakpoint y descarta comentarios", () => {
    const text = [
      "-- header comment",
      "INSERT INTO t (a) VALUES (1);",
      "--> statement-breakpoint",
      "-- another comment",
      "INSERT INTO u (b) VALUES (2);",
    ].join("\n");
    expect(splitDumpStatements(text)).toEqual([
      "INSERT INTO t (a) VALUES (1);",
      "INSERT INTO u (b) VALUES (2);",
    ]);
  });
});

describe("lit", () => {
  it("serializa null, number, boolean, Date, string, object (jsonb) y array", () => {
    expect(lit(null)).toBe("NULL");
    expect(lit(undefined)).toBe("NULL");
    expect(lit(4.5)).toBe("4.5");
    expect(lit(Number.NaN)).toBe("NULL");
    expect(lit(true)).toBe("true");
    expect(lit(new Date("2026-12-21T00:00:00.000Z"))).toBe("'2026-12-21T00:00:00.000Z'");
    expect(lit("O'Neil")).toBe("'O''Neil'");
    expect(lit({ a: 1 })).toBe(`'${JSON.stringify({ a: 1 })}'`);
    expect(lit(["x", "y"])).toBe(`'${JSON.stringify(["x", "y"])}'`);
  });
});