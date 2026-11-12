// Up to two letters for an avatar: from the name, else from the email.
export function getInitials(name: string, email: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const source = words.length > 0 ? words.slice(0, 2) : [email.trim()];
  return source
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toLocaleUpperCase("ro");
}
