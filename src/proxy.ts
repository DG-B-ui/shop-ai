import { getSessionCookie } from "better-auth/cookies";
import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { isLocale, LOCALE_COOKIE, routing } from "@/i18n/routing";

const intlMiddleware = createMiddleware(routing);

const PROTECTED_PATHS = ["/dashboard"];

// 1. next-intl: redirects unprefixed paths to /ro or /en (cookie, then
//    Accept-Language, then ro).
// 2. Optimistic auth redirect: only checks that a session cookie exists, never
//    whether it is valid. Protected pages and actions check the session on the
//    server.
// 3. Keeps NEXT_LOCALE equal to the URL locale on every page load, so route
//    handlers (outside /[locale]) answer in the language the user sees.
export function proxy(request: NextRequest) {
  const response = intlMiddleware(request);
  if (response.headers.has("location")) {
    return response;
  }

  const [, locale, ...rest] = request.nextUrl.pathname.split("/");
  if (!isLocale(locale)) {
    return response;
  }

  const path = `/${rest.join("/")}`;
  const isProtected = PROTECTED_PATHS.some(
    (p) => path === p || path.startsWith(`${p}/`),
  );
  const result =
    isProtected && !getSessionCookie(request)
      ? NextResponse.redirect(new URL(`/${locale}/sign-in`, request.url))
      : response;

  if (isDocumentRequest(request)) {
    result.cookies.set(LOCALE_COOKIE, locale, { path: "/", sameSite: "lax" });
  }
  return result;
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
