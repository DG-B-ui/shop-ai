import { getSessionCookie } from "better-auth/cookies";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_COOKIE, routing } from "@/i18n/routing";

const intlMiddleware = createMiddleware(routing);

const PROTECTED_PATHS = ["/dashboard"];
const AUTH_PAGES = ["/sign-in", "/sign-up"];
const SESSION_CHECK_TIMEOUT_MS = 2_000;

// Better Auth's session cookies (default "better-auth" prefix), plain on http
// and "__Secure-" on https; cleared together when the session is gone.
const SESSION_COOKIE_NAMES = ["session_token", "session_data", "dont_remember"].flatMap((name) => [
  `better-auth.${name}`,
  `__Secure-better-auth.${name}`,
]);

// 1. next-intl: redirects unprefixed paths to /ro or /en (cookie, then
//    Accept-Language, then ro).
// 2. Optimistic auth redirect for /dashboard: only checks that a session
//    cookie exists, never whether it is valid. Protected pages and actions
//    check the session on the server.
// 3. Signed-in users never see /sign-in or /sign-up (task 9). Only there, and
//    only with a session cookie (rare: a signed-in user following a link, or
//    a stale cookie), the session is checked for real:
//    - valid: redirect to the dashboard;
//    - gone (revoked, expired, database reset): serve the page and clear the
//      cookies. A cookie-only check would loop here, because the dashboard
//      sends an invalid session back to /sign-in;
//    - unknown (the check failed): serve the page, cookies untouched.
//    The check asks Better Auth's own endpoint over HTTP rather than importing
//    the auth instance: with src/server/auth (and the database) in the proxy
//    bundle, the dev server reloaded open pages while other routes compiled,
//    which emptied forms being typed in (seen in the e2e auth specs).
//    The proxy still only redirects; it protects nothing. A page brought back
//    from the client router's kept routes (Back) makes no request at all, so
//    RedirectIfSignedIn on the auth pages covers that case.
// 4. Keeps NEXT_LOCALE equal to the URL locale on every page load, so route
//    handlers (outside /[locale]) answer in the language the user sees.
export async function proxy(request: NextRequest) {
  const response = intlMiddleware(request);
  if (response.headers.has("location")) {
    return response;
  }

  const [, locale, ...rest] = request.nextUrl.pathname.split("/");
  if (!isLocale(locale)) {
    return response;
  }

  const path = `/${rest.join("/")}`;
  const hasSessionCookie = Boolean(getSessionCookie(request));
  let result = response;

  if (isUnder(path, PROTECTED_PATHS) && !hasSessionCookie) {
    result = NextResponse.redirect(new URL(`/${locale}/sign-in`, request.url));
  } else if (isUnder(path, AUTH_PAGES) && hasSessionCookie) {
    const session = await fetchSession(request);
    if (session === "valid") {
      result = NextResponse.redirect(new URL(`/${locale}/dashboard`, request.url));
    } else if (session === "none") {
      clearSessionCookies(result);
    }
  }

  if (isDocumentRequest(request)) {
    result.cookies.set(LOCALE_COOKIE, locale, { path: "/", sameSite: "lax" });
  }
  return result;
}

// GET /api/auth/get-session answers the session as JSON, or null without one.
// Only the cookie header is forwarded. A check that takes longer than
// SESSION_CHECK_TIMEOUT_MS counts as failed ("unknown"): the page is served and
// the cookies are left alone, so a slow auth route never holds up the page.
// On Vercel previews, Deployment Protection most likely blocks this self-call
// (it carries no bypass), so the redirect only works in production.
async function fetchSession(request: NextRequest): Promise<"valid" | "none" | "unknown"> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SESSION_CHECK_TIMEOUT_MS);
  try {
    const response = await fetch(new URL("/api/auth/get-session", request.nextUrl.origin), {
      headers: { cookie: request.headers.get("cookie") ?? "" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) return "unknown";
    const body: unknown = await response.json();
    return body && typeof body === "object" && "session" in body && body.session ? "valid" : "none";
  } catch {
    return "unknown";
  } finally {
    clearTimeout(timer);
  }
}

function isUnder(path: string, prefixes: string[]) {
  return prefixes.some((p) => path === p || path.startsWith(`${p}/`));
}

// A "__Secure-" cookie is only accepted (and so only deleted) with Secure.
// Expires, not maxAge: 0. With maxAge: 0, Next (16.4, dev) sent every cookie
// a second time without Max-Age when rendering the page, so the browser kept
// empty session cookies (seen in auth-redirect.spec.ts).
function clearSessionCookies(response: NextResponse) {
  for (const name of SESSION_COOKIE_NAMES) {
    response.cookies.set(name, "", { path: "/", expires: new Date(0), secure: name.startsWith("__Secure-") });
  }
}

// Background requests of the client router (prefetches, revalidations of
// previously visited routes in another locale) must not overwrite the cookie;
// next-intl uses the same check.
function isDocumentRequest(request: NextRequest) {
  const dest = request.headers.get("sec-fetch-dest");
  return dest === null || dest === "document";
}

export const config = {
  // Everything except API routes, Next internals and files with an extension.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
