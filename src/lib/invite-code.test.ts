import { describe, expect, it } from "vitest";
import {
  formatInviteCode,
  generateInviteCode,
  INVITE_CODE_ALPHABET,
  inviteCodeFromSearch,
  isValidInviteCode,
  MAX_INVITE_CODE_INPUT,
  normalizeInviteCode,
} from "./invite-code";

describe("normalizeInviteCode", () => {
  it("uppercases and removes spaces and dashes", () => {
    expect(normalizeInviteCode(" ab3d-ef7h -jk ")).toBe("AB3DEF7HJK");
  });

  it("removes every kind of whitespace and dash-like character", () => {
    expect(normalizeInviteCode("ab3d\tef7h jk–mn")).toBe("AB3DEF7HJKMN");
  });

  it("returns an empty string for blank input", () => {
    expect(normalizeInviteCode("  - ")).toBe("");
  });
});

describe("isValidInviteCode", () => {
  it.each(["AB3DEF7HJK", "E2EINVITE", "ANA2026"])("accepts %s", (code) => {
    expect(isValidInviteCode(code)).toBe(true);
  });

  it.each([
    ["too short", "AB3D"],
    ["lowercase (not normalized)", "ab3def7hjk"],
    ["a dash (not normalized)", "AB3D-EF7H"],
    ["other characters", "AB3D!EF7H"],
    ["too long", "A".repeat(33)],
  ])("rejects %s", (_reason, code) => {
    expect(isValidInviteCode(code)).toBe(false);
  });

  it("keeps the raw input cap above the longest valid code", () => {
    expect(MAX_INVITE_CODE_INPUT).toBeGreaterThan(32);
  });
});

describe("generateInviteCode", () => {
  it("makes 10 characters from the unambiguous alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateInviteCode();
      expect(code).toMatch(/^[0-9A-Z]{10}$/);
      for (const char of code) expect(INVITE_CODE_ALPHABET).toContain(char);
      expect(isValidInviteCode(code)).toBe(true);
    }
  });

  it("never uses I, L, O or U", () => {
    expect(INVITE_CODE_ALPHABET).toHaveLength(32);
    expect(INVITE_CODE_ALPHABET).not.toMatch(/[ILOU]/);
  });

  it("does not repeat", () => {
    const codes = new Set(Array.from({ length: 1000 }, () => generateInviteCode()));
    expect(codes.size).toBe(1000);
  });
});

describe("formatInviteCode", () => {
  it("groups a 10-character code as XXXX-XXXX-XX", () => {
    expect(formatInviteCode("AB3DEF7HJK")).toBe("AB3D-EF7H-JK");
  });

  it("groups other lengths in fours", () => {
    expect(formatInviteCode("E2EINVITE")).toBe("E2EI-NVIT-E");
    expect(formatInviteCode("ANA2")).toBe("ANA2");
  });

  it("round-trips through normalizeInviteCode", () => {
    const code = generateInviteCode();
    expect(normalizeInviteCode(formatInviteCode(code))).toBe(code);
  });
});

describe("inviteCodeFromSearch", () => {
  it("returns the ?code= value normalized and in display form", () => {
    expect(inviteCodeFromSearch("?code=ab3d%20ef7h-jk")).toBe("AB3D-EF7H-JK");
  });

  it("reads the code among other parameters, with or without the leading ?", () => {
    expect(inviteCodeFromSearch("utm=x&code=e2e-local")).toBe("E2EL-OCAL");
  });

  it("returns null without a code", () => {
    expect(inviteCodeFromSearch("")).toBeNull();
    expect(inviteCodeFromSearch("?other=1")).toBeNull();
  });

  it("returns null for a blank code or one with only dashes and spaces", () => {
    expect(inviteCodeFromSearch("?code=")).toBeNull();
    expect(inviteCodeFromSearch("?code=%20-%20")).toBeNull();
  });

  it("returns null for input longer than the raw input cap", () => {
    expect(inviteCodeFromSearch(`?code=${"A".repeat(MAX_INVITE_CODE_INPUT + 1)}`)).toBeNull();
  });

  it("uses the first code when there are several", () => {
    expect(inviteCodeFromSearch("?code=first1&code=second2")).toBe("FIRS-T1");
  });
});
