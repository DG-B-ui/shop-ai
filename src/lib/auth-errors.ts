import type { Messages } from "next-intl";

// Maps Better Auth error codes to keys in the AuthErrors messages, used by the
// sign-up and sign-in forms. Unknown or missing codes get the generic message.

export type AuthErrorKey = keyof Messages["AuthErrors"];

const KEYS: Record<string, AuthErrorKey> = {
  USER_ALREADY_EXISTS: "userExists",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "userExists",
  INVALID_EMAIL_OR_PASSWORD: "invalidCredentials",
  PASSWORD_TOO_SHORT: "passwordTooShort",
  // Invite-only sign-up (src/server/auth.ts).
  INVITE_CODE_REQUIRED: "inviteRequired",
  INVITE_CODE_INVALID: "inviteInvalid",
};

export function authErrorKey(code: string | undefined): AuthErrorKey {
  if (code && Object.hasOwn(KEYS, code)) {
    return KEYS[code];
  }
  return "generic";
}
