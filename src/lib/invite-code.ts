// Invite codes (task 7.5): the format shared by the service, the create script
// and the tests. Codes are stored normalized (uppercase letters and digits
// only) and shown grouped in fours (AB3D-EF7H-JK), so people can type them
// with or without dashes, spaces or capitals.

// Crockford's base32 alphabet: no I, L, O or U, so no 1/I/L or 0/O mix-ups.
export const INVITE_CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

// 10 characters × 5 bits = 50 bits: not guessable through the rate-limited
// sign-up endpoint.
const GENERATED_LENGTH = 10;

// A stored code: 6–32 uppercase letters or digits (custom codes from the
// script may use any letter).
const VALID_CODE = /^[A-Z0-9]{6,32}$/;

// Raw input longer than this is not a code at all (dashes and spaces
// included); it is rejected before any normalizing or querying.
export const MAX_INVITE_CODE_INPUT = 64;

// Uppercase, with whitespace and dash-like characters removed.
export function normalizeInviteCode(input: string): string {
  return input.replace(/[\s\p{Pd}]/gu, "").toUpperCase();
}

export function isValidInviteCode(code: string): boolean {
  return VALID_CODE.test(code);
}

// A random code. 256 is a multiple of 32, so taking each byte modulo 32 is
// unbiased.
export function generateInviteCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(GENERATED_LENGTH));
  return Array.from(bytes, (byte) => INVITE_CODE_ALPHABET[byte % INVITE_CODE_ALPHABET.length]).join("");
}

// For display: groups of four separated by dashes.
export function formatInviteCode(code: string): string {
  return code.match(/.{1,4}/g)?.join("-") ?? code;
}

// The code of an invite link (/sign-up?code=…), to fill in the sign-up form:
// normalized like the server does, then shown grouped. Null when there is no
// usable code. Prefilling is only a convenience; the server checks the code.
export function inviteCodeFromSearch(search: string): string | null {
  const raw = new URLSearchParams(search).get("code");
  if (raw === null || raw.length > MAX_INVITE_CODE_INPUT) return null;
  const code = normalizeInviteCode(raw);
  return code === "" ? null : formatInviteCode(code);
}
