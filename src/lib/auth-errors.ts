// Maps Better Auth error codes to Romanian messages for the sign-up and
// sign-in forms. Unknown or missing codes get a generic message.

const MESSAGES: Record<string, string> = {
  USER_ALREADY_EXISTS: "Există deja un cont cu acest email.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Există deja un cont cu acest email.",
  INVALID_EMAIL_OR_PASSWORD: "Email sau parolă greșită.",
  PASSWORD_TOO_SHORT: "Parola trebuie să aibă cel puțin 8 caractere.",
};

const GENERIC_MESSAGE = "A apărut o eroare. Încearcă din nou.";

export function authErrorMessage(code: string | undefined): string {
  if (code && Object.hasOwn(MESSAGES, code)) {
    return MESSAGES[code];
  }
  return GENERIC_MESSAGE;
}
