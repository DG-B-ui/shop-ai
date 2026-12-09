import { describe, expect, it } from "vitest";
import { parseDeleteUsersArgs } from "./delete-users-args";

describe("parseDeleteUsersArgs", () => {
  it("is a dry run without --yes", () => {
    expect(parseDeleteUsersArgs(["--keep", "ana@example.com"])).toEqual({
      ok: true,
      input: { keepEmail: "ana@example.com", apply: false },
    });
  });

  it("applies with --yes", () => {
    expect(parseDeleteUsersArgs(["--keep=ana@example.com", "--yes"])).toEqual({
      ok: true,
      input: { keepEmail: "ana@example.com", apply: true },
    });
  });

  it("trims and lowercases the kept email", () => {
    expect(parseDeleteUsersArgs(["--keep", "  Ana@Example.COM "])).toMatchObject({
      ok: true,
      input: { keepEmail: "ana@example.com" },
    });
  });

  it("ignores --allow-remote (read by the database guard)", () => {
    expect(parseDeleteUsersArgs(["--keep", "ana@example.com", "--allow-remote=db.example.com"])).toMatchObject({
      ok: true,
    });
  });

  it.each([
    ["a missing --keep", []],
    ["--yes without --keep", ["--yes"]],
    ["an empty --keep", ["--keep", "  "]],
    ["a --keep that is not an email", ["--keep", "ana"]],
    ["an unknown option", ["--keep", "ana@example.com", "--force"]],
    ["a stray argument", ["--keep", "ana@example.com", "bob@example.com"]],
  ])("rejects %s", (_reason, args) => {
    expect(parseDeleteUsersArgs(args)).toMatchObject({ ok: false, error: expect.any(String) });
  });
});
