import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "./proxy";

const SESSION_COOKIE = "better-auth.session_token=token";

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(new URL(path, "http://localhost:3000"), { headers });
}

function redirectPath(response: Response) {
  const location = response.headers.get("location");
  return location ? new URL(location).pathname : null;
}

describe("proxy", () => {
  it("redirects / to /ro by default", () => {
    expect(redirectPath(proxy(request("/")))).toBe("/ro");
  });

  it("adds the locale prefix to an unprefixed path", () => {
    expect(redirectPath(proxy(request("/dashboard")))).toBe("/ro/dashboard");
  });

  it("redirects / to the locale in the NEXT_LOCALE cookie", () => {
    expect(redirectPath(proxy(request("/", { cookie: "NEXT_LOCALE=en" })))).toBe(
      "/en",
    );
  });

  it("redirects the dashboard to sign-in in the same locale without a session", () => {
    expect(redirectPath(proxy(request("/en/dashboard")))).toBe("/en/sign-in");
  });

  it("lets the dashboard through with a session cookie", () => {
    const response = proxy(request("/ro/dashboard", { cookie: SESSION_COOKIE }));

    expect(redirectPath(response)).toBeNull();
  });

  it("sets NEXT_LOCALE from the URL locale over an outdated cookie", () => {
    const response = proxy(request("/en/sign-in", { cookie: "NEXT_LOCALE=ro" }));

    expect(response.cookies.get("NEXT_LOCALE")?.value).toBe("en");
  });

  it("sets NEXT_LOCALE on a direct visit even when it matches Accept-Language", () => {
    const response = proxy(
      request("/en/sign-in", {
        "accept-language": "en-US,en;q=0.9",
        "sec-fetch-dest": "document",
      }),
    );

    expect(response.cookies.get("NEXT_LOCALE")?.value).toBe("en");
  });

  it("does not touch NEXT_LOCALE on background router requests", () => {
    const response = proxy(
      request("/ro", { cookie: "NEXT_LOCALE=en", "sec-fetch-dest": "empty" }),
    );

    expect(response.cookies.get("NEXT_LOCALE")).toBeUndefined();
  });
});
