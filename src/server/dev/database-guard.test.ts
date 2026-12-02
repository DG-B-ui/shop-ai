import { describe, expect, it } from "vitest";
import { allowRemoteHostArg, databaseTargetError } from "./database-guard";

const NEON = "postgres://user:secret@ep-quiet-sun-123.eu-central-1.aws.neon.tech/neondb?sslmode=require";

describe("databaseTargetError", () => {
  it("refuses when DATABASE_URL is not set", () => {
    expect(databaseTargetError("db:seed", { url: undefined })).toMatch(/DATABASE_URL is not set/);
  });

  it("refuses a malformed DATABASE_URL", () => {
    expect(databaseTargetError("db:seed", { url: "not a url" })).toMatch(/not a valid URL/);
  });

  it.each(["postgres://shop_ai:x@localhost:5432/shop_ai", "postgres://shop_ai:x@127.0.0.1:5432/shop_ai"])(
    "allows a local database: %s",
    (url) => {
      expect(databaseTargetError("db:seed", { url })).toBeNull();
    },
  );

  it("refuses a remote database without the flag and names the host and the flag", () => {
    const error = databaseTargetError("invite:create", { url: NEON });

    expect(error).toContain("ep-quiet-sun-123.eu-central-1.aws.neon.tech");
    expect(error).toContain("--allow-remote=ep-quiet-sun-123.eu-central-1.aws.neon.tech");
    expect(error).not.toContain("secret");
  });

  it("allows a remote database when the flag names exactly its host", () => {
    expect(
      databaseTargetError("invite:create", {
        url: NEON,
        allowRemoteHost: "ep-quiet-sun-123.eu-central-1.aws.neon.tech",
      }),
    ).toBeNull();
  });

  it("compares the host case-insensitively", () => {
    expect(
      databaseTargetError("invite:create", { url: NEON, allowRemoteHost: "EP-QUIET-SUN-123.eu-central-1.aws.neon.tech" }),
    ).toBeNull();
  });

  it.each([
    ["another host", "ep-other-456.eu-central-1.aws.neon.tech"],
    ["only part of the host", "neon.tech"],
    ["an empty value", ""],
  ])("refuses when the flag names %s", (_reason, allowRemoteHost) => {
    expect(databaseTargetError("invite:create", { url: NEON, allowRemoteHost })).toMatch(/Refusing to run/);
  });
});

describe("allowRemoteHostArg", () => {
  it("reads --allow-remote=<host>", () => {
    expect(allowRemoteHostArg(["--note", "Ana", "--allow-remote=db.example.com"])).toBe("db.example.com");
  });

  it("is undefined without the flag", () => {
    expect(allowRemoteHostArg(["--note", "Ana"])).toBeUndefined();
  });
});
