import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("db client", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("throws a clear error when DATABASE_URL is not set", async () => {
    vi.stubEnv("DATABASE_URL", "");

    await expect(import("./index")).rejects.toThrow(
      "DATABASE_URL is not set; add it to .env.local",
    );
  });

  it("exports a db client without connecting on import", async () => {
    // Nothing listens on this port; postgres-js only connects on the first query.
    vi.stubEnv("DATABASE_URL", "postgres://user:pass@127.0.0.1:1/none");

    const { db } = await import("./index");

    expect(db).toBeDefined();
  });
});
