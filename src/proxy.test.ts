import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { proxy } from "./proxy";

// The proxy asks Better Auth's own endpoint (GET /api/auth/get-session) for
// the session; `fetch` is stubbed with what the endpoint answers.
const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", fetchMock);

function sessionResponse(body: unknown) {
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
}

const SESSION_COOKIE = "better-auth.session_token=token";

function request(path: string, headers: Record<string, string> = {}) {
  return new NextRequest(new URL(path, "http://localhost:3000"), { headers });
}

function redirectPath(response: Response) {
  const location = response.headers.get("location");
  return location ? new URL(location).pathname : null;
}

function redirectUrl(response: Response) {
  const location = response.headers.get("location");
  return location ? new URL(location) : null;
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => sessionResponse(null));
});

describe("proxy", () => {
  it("redirects / to /ro by default", async () => {
    expect(redirectPath(await proxy(request("/")))).toBe("/ro");
  });

  it("adds the locale prefix to an unprefixed path", async () => {
    expect(redirectPath(await proxy(request("/dashboard")))).toBe("/ro/dashboard");
  });

  it("redirects / to the locale in the NEXT_LOCALE cookie", async () => {
    expect(redirectPath(await proxy(request("/", { cookie: "NEXT_LOCALE=en" })))).toBe(
      "/en",
    );
  });

  it("redirects the dashboard to sign-in in the same locale without a session", async () => {
    expect(redirectPath(await proxy(request("/en/dashboard")))).toBe("/en/sign-in");
  });

  it("lets the dashboard through with a session cookie, without asking for the session", async () => {
    const response = await proxy(request("/ro/dashboard", { cookie: SESSION_COOKIE }));

    expect(redirectPath(response)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sets NEXT_LOCALE from the URL locale over an outdated cookie", async () => {
    const response = await proxy(request("/en/sign-in", { cookie: "NEXT_LOCALE=ro" }));

    expect(response.cookies.get("NEXT_LOCALE")?.value).toBe("en");
  });

  it("sets NEXT_LOCALE on a direct visit even when it matches Accept-Language", async () => {
    const response = await proxy(
      request("/en/sign-in", {
        "accept-language": "en-US,en;q=0.9",
        "sec-fetch-dest": "document",
      }),
    );

    expect(response.cookies.get("NEXT_LOCALE")?.value).toBe("en");
  });

  it("does not touch NEXT_LOCALE on background router requests", async () => {
    const response = await proxy(
      request("/ro", { cookie: "NEXT_LOCALE=en", "sec-fetch-dest": "empty" }),
    );

    expect(response.cookies.get("NEXT_LOCALE")).toBeUndefined();
  });
});

describe("proxy: auth pages", () => {
  it("serves sign-in and sign-up without a session cookie, without looking anything up", async () => {
    for (const path of ["/ro/sign-in", "/en/sign-up?code=AB3D"]) {
      expect(redirectPath(await proxy(request(path)))).toBeNull();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a signed-in user from sign-in to the dashboard", async () => {
    fetchMock.mockImplementation(async () => sessionResponse({ session: { id: "s" }, user: { id: "u" } }));

    const response = await proxy(request("/ro/sign-in", { cookie: SESSION_COOKIE }));

    expect(redirectPath(response)).toBe("/ro/dashboard");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends a signed-in user from sign-up to the dashboard in the same locale, without the query", async () => {
    fetchMock.mockImplementation(async () => sessionResponse({ session: { id: "s" }, user: { id: "u" } }));

    const response = await proxy(request("/en/sign-up?code=AB3D", { cookie: SESSION_COOKIE }));

    expect(redirectPath(response)).toBe("/en/dashboard");
    expect(redirectUrl(response)?.search).toBe("");
  });

  it("serves the page and clears the session cookies when the cookie's session is no longer valid", async () => {
    const response = await proxy(
      request("/ro/sign-in", { cookie: `${SESSION_COOKIE}; better-auth.session_data=x` }),
    );

    expect(redirectPath(response)).toBeNull();
    for (const name of [
      "better-auth.session_token",
      "better-auth.session_data",
      "better-auth.dont_remember",
      "__Secure-better-auth.session_token",
      "__Secure-better-auth.session_data",
      "__Secure-better-auth.dont_remember",
    ]) {
      const cookie = response.cookies.get(name);
      expect(cookie?.value, name).toBe("");
      expect(cookie?.maxAge ?? cookie?.expires, name).toBeDefined();
    }
    // The locale cookie is still kept in sync.
    expect(response.cookies.get("NEXT_LOCALE")?.value).toBe("ro");
  });

  it("asks Better Auth's get-session endpoint on the same origin, forwarding only the cookie header", async () => {
    await proxy(
      request("/ro/sign-up", {
        cookie: SESSION_COOKIE,
        authorization: "Bearer x",
        "user-agent": "test",
        "x-forwarded-for": "203.0.113.7",
      }),
    );

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("http://localhost:3000/api/auth/get-session");
    expect([...new Headers(init?.headers).entries()]).toEqual([["cookie", SESSION_COOKIE]]);
    expect(init?.cache).toBe("no-store");
  });

  it("gives up after 2 s: serves the page and keeps the cookies", async () => {
    vi.useFakeTimers();
    try {
      // Never answers; rejects only when the proxy aborts it.
      fetchMock.mockImplementation(
        (_url, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
          }),
      );

      const pending = proxy(request("/ro/sign-in", { cookie: SESSION_COOKIE }));
      await vi.advanceTimersByTimeAsync(1_999);
      let settled = false;
      void pending.then(() => (settled = true));
      await vi.advanceTimersByTimeAsync(0);
      expect(settled).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      const response = await pending;

      expect(redirectPath(response)).toBeNull();
      expect(response.cookies.get("better-auth.session_token")).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("serves the page and keeps the cookies when the session can't be checked", async () => {
    for (const failure of [
      async () => {
        throw new TypeError("fetch failed");
      },
      async () => new Response("oops", { status: 500 }),
    ]) {
      fetchMock.mockImplementation(failure);

      const response = await proxy(request("/ro/sign-in", { cookie: SESSION_COOKIE }));

      expect(redirectPath(response)).toBeNull();
      expect(response.cookies.get("better-auth.session_token")).toBeUndefined();
    }
  });
});
