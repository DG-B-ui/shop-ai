// Which database a script may write to. Scripts run against the local Docker
// database; a remote one (Neon) only with --allow-remote=<host> naming exactly
// the host in DATABASE_URL, so a production run is always deliberate and
// never an accident of whatever DATABASE_URL happens to be set.

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

// Null if the script may run; otherwise the reason to refuse. Never includes
// the URL's credentials.
export function databaseTargetError(
  script: string,
  { url, allowRemoteHost }: { url: string | undefined; allowRemoteHost?: string },
): string | null {
  if (!url) return "DATABASE_URL is not set; add it to .env.local";
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return "DATABASE_URL is not a valid URL";
  }
  if (LOCAL_HOSTS.includes(host)) return null;
  if (allowRemoteHost !== undefined && allowRemoteHost.trim().toLowerCase() === host) return null;
  return (
    `Refusing to run: ${script} only runs against a local database, but DATABASE_URL points at "${host}". ` +
    `To run it there on purpose, add --allow-remote=${host}.`
  );
}

// The value of --allow-remote=<host> in a script's arguments.
export function allowRemoteHostArg(args: readonly string[]): string | undefined {
  const flag = args.find((arg) => arg.startsWith("--allow-remote="));
  return flag?.slice("--allow-remote=".length);
}
