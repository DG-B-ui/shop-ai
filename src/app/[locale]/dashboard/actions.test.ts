import { beforeEach, describe, expect, it, vi } from "vitest";
import { updateDescriptionLanguageAction } from "./actions";

const { getSession, headers, redirect, refresh, updateDescriptionLanguage } =
  vi.hoisted(() => ({
    getSession: vi.fn(),
    headers: vi.fn(),
    // The real redirect throws to stop the action; the fake does the same.
    redirect: vi.fn(() => {
      throw new Error("NEXT_REDIRECT");
    }),
    refresh: vi.fn(),
    updateDescriptionLanguage: vi.fn(),
  }));

vi.mock("next/headers", () => ({ headers }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("@/i18n/navigation", () => ({ redirect }));
vi.mock("@/server/auth", () => ({ auth: { api: { getSession } } }));
vi.mock("@/server/services/shops", () => ({ updateDescriptionLanguage }));

function form(language: string | null) {
  const data = new FormData();
  if (language !== null) {
    data.set("language", language);
  }
  return data;
}

describe("updateDescriptionLanguageAction", () => {
  beforeEach(() => {
    getSession.mockReset().mockResolvedValue({ user: { id: "user-1" } });
    headers.mockReset().mockResolvedValue(new Headers({ cookie: "NEXT_LOCALE=en" }));
    redirect.mockClear();
    refresh.mockReset();
    updateDescriptionLanguage.mockReset().mockResolvedValue({ id: "shop-1" });
  });

  it("redirects to sign-in in the UI locale without a session", async () => {
    getSession.mockResolvedValue(null);

    await expect(updateDescriptionLanguageAction(form("en"))).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith({ href: "/sign-in", locale: "en" });
    expect(updateDescriptionLanguage).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([["de"], [""], [null]])(
    "rejects language %j without calling the service",
    async (language) => {
      await expect(updateDescriptionLanguageAction(form(language))).rejects.toThrow();

      expect(updateDescriptionLanguage).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it("updates the signed-in owner's shop and refreshes the page", async () => {
    await updateDescriptionLanguageAction(form("en"));

    expect(updateDescriptionLanguage).toHaveBeenCalledWith("user-1", "en");
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
