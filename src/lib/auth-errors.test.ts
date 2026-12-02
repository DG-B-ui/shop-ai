import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import ro from "../../messages/ro.json";
import { authErrorKey } from "./auth-errors";

describe("authErrorKey", () => {
  it.each(["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"])(
    "maps %s to userExists",
    (code) => {
      expect(authErrorKey(code)).toBe("userExists");
    },
  );

  it("maps INVALID_EMAIL_OR_PASSWORD to invalidCredentials", () => {
    expect(authErrorKey("INVALID_EMAIL_OR_PASSWORD")).toBe("invalidCredentials");
  });

  it("maps PASSWORD_TOO_SHORT to passwordTooShort", () => {
    expect(authErrorKey("PASSWORD_TOO_SHORT")).toBe("passwordTooShort");
  });

  it("maps INVITE_CODE_REQUIRED to inviteRequired", () => {
    expect(authErrorKey("INVITE_CODE_REQUIRED")).toBe("inviteRequired");
  });

  it("maps INVITE_CODE_INVALID to inviteInvalid", () => {
    expect(authErrorKey("INVITE_CODE_INVALID")).toBe("inviteInvalid");
  });

  it("returns generic for an unknown code", () => {
    expect(authErrorKey("SOMETHING_ELSE")).toBe("generic");
  });

  it("returns generic when there is no code", () => {
    expect(authErrorKey(undefined)).toBe("generic");
  });

  it("returns generic for an inherited object property name", () => {
    expect(authErrorKey("toString")).toBe("generic");
  });

  it.each([
    ["ro", ro],
    ["en", en],
  ])("every key has a message in %s", (_locale, messages) => {
    const codes = [
      "USER_ALREADY_EXISTS",
      "INVALID_EMAIL_OR_PASSWORD",
      "PASSWORD_TOO_SHORT",
      "INVITE_CODE_REQUIRED",
      "INVITE_CODE_INVALID",
      undefined,
    ];
    for (const code of codes) {
      expect(messages.AuthErrors[authErrorKey(code)]).toEqual(expect.any(String));
    }
  });
});
