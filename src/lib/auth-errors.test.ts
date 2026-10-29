import { describe, expect, it } from "vitest";
import { authErrorMessage } from "./auth-errors";

const GENERIC = "A apărut o eroare. Încearcă din nou.";

describe("authErrorMessage", () => {
  it.each(["USER_ALREADY_EXISTS", "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"])(
    "maps %s to the email-already-used message",
    (code) => {
      expect(authErrorMessage(code)).toBe(
        "Există deja un cont cu acest email.",
      );
    },
  );

  it("maps INVALID_EMAIL_OR_PASSWORD to the wrong-credentials message", () => {
    expect(authErrorMessage("INVALID_EMAIL_OR_PASSWORD")).toBe(
      "Email sau parolă greșită.",
    );
  });

  it("maps PASSWORD_TOO_SHORT to the minimum-length message", () => {
    expect(authErrorMessage("PASSWORD_TOO_SHORT")).toBe(
      "Parola trebuie să aibă cel puțin 8 caractere.",
    );
  });

  it("returns the generic message for an unknown code", () => {
    expect(authErrorMessage("SOMETHING_ELSE")).toBe(GENERIC);
  });

  it("returns the generic message when there is no code", () => {
    expect(authErrorMessage(undefined)).toBe(GENERIC);
  });
});
