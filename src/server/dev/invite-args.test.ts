import { describe, expect, it } from "vitest";
import { parseInviteArgs } from "./invite-args";

const NOW = new Date("2026-12-02T10:00:00Z");

describe("parseInviteArgs", () => {
  it("defaults to one use, no expiry, no note, a random code", () => {
    expect(parseInviteArgs([], NOW)).toEqual({
      ok: true,
      input: { maxUses: 1, expiresAt: null, note: null, code: undefined },
    });
  });

  it("reads every option", () => {
    expect(
      parseInviteArgs(["--note", "Ana Pop", "--max-uses", "3", "--expires-days", "14", "--code", "ana-2026"], NOW),
    ).toEqual({
      ok: true,
      input: {
        maxUses: 3,
        expiresAt: new Date("2026-12-16T10:00:00Z"),
        note: "Ana Pop",
        code: "ana-2026",
      },
    });
  });

  it("accepts --option=value", () => {
    expect(parseInviteArgs(["--max-uses=5", "--note=Ana"], NOW)).toMatchObject({
      ok: true,
      input: { maxUses: 5, note: "Ana" },
    });
  });

  it("ignores --allow-remote (read by the database guard)", () => {
    expect(parseInviteArgs(["--allow-remote=db.example.com"], NOW)).toMatchObject({ ok: true });
  });

  it.each([
    ["max uses of 0", ["--max-uses", "0"]],
    ["a non-integer max uses", ["--max-uses", "1.5"]],
    ["a non-numeric max uses", ["--max-uses", "many"]],
    ["expiry days of 0", ["--expires-days", "0"]],
    ["negative expiry days", ["--expires-days", "-3"]],
    ["an unknown option", ["--uses", "3"]],
    ["a stray argument", ["Ana"]],
  ])("rejects %s", (_reason, args) => {
    expect(parseInviteArgs(args, NOW)).toMatchObject({ ok: false, error: expect.any(String) });
  });
});
