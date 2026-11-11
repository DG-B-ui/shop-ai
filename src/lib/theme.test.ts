import { describe, expect, it } from "vitest";
import {
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
  applyTheme,
  parseThemePreference,
  readStoredPreference,
  resolveTheme,
  writeStoredPreference,
} from "./theme";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    data,
  };
}

// Storage that throws, like localStorage with blocked site data.
const blockedStorage = {
  getItem: (): string | null => {
    throw new Error("SecurityError");
  },
  setItem: (): void => {
    throw new Error("SecurityError");
  },
};

function fakeRoot() {
  const attributes = new Map<string, string>();
  return {
    setAttribute: (name: string, value: string) => {
      attributes.set(name, value);
    },
    style: { colorScheme: "" },
    attributes,
  };
}

describe("parseThemePreference", () => {
  it.each(["light", "dark", "system"] as const)("keeps %s", (value) => {
    expect(parseThemePreference(value)).toBe(value);
  });

  it.each([null, undefined, "", "blue", 1])("falls back to system for %j", (value) => {
    expect(parseThemePreference(value)).toBe("system");
  });
});

describe("resolveTheme", () => {
  it("uses an explicit choice regardless of the system setting", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("follows the system setting for system", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});

describe("readStoredPreference", () => {
  it("reads the stored preference", () => {
    expect(readStoredPreference(memoryStorage({ [THEME_STORAGE_KEY]: "dark" }))).toBe("dark");
  });

  it("falls back to system when nothing or something invalid is stored", () => {
    expect(readStoredPreference(memoryStorage())).toBe("system");
    expect(readStoredPreference(memoryStorage({ [THEME_STORAGE_KEY]: "blue" }))).toBe("system");
  });

  it("falls back to system when storage is unavailable", () => {
    expect(readStoredPreference(blockedStorage)).toBe("system");
    expect(readStoredPreference(null)).toBe("system");
  });
});

describe("writeStoredPreference", () => {
  it("stores the preference", () => {
    const storage = memoryStorage();
    writeStoredPreference(storage, "light");
    expect(storage.data.get(THEME_STORAGE_KEY)).toBe("light");
  });

  it("does not throw when storage is unavailable", () => {
    expect(() => writeStoredPreference(blockedStorage, "dark")).not.toThrow();
    expect(() => writeStoredPreference(null, "dark")).not.toThrow();
  });
});

describe("applyTheme", () => {
  it("sets data-theme and color-scheme on the root", () => {
    const root = fakeRoot();
    applyTheme(root, "dark");
    expect(root.attributes.get("data-theme")).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");
  });
});

// The inline script runs in <head> before first paint, outside React.
describe("THEME_INIT_SCRIPT", () => {
  function runScript(storage: object, systemDark: boolean) {
    const root = fakeRoot();
    const document = { documentElement: root };
    const window = {
      matchMedia: (query: string) => ({
        matches: query === "(prefers-color-scheme: dark)" && systemDark,
      }),
    };
    new Function("document", "window", "localStorage", THEME_INIT_SCRIPT)(
      document,
      window,
      storage,
    );
    return root;
  }

  it("applies a stored dark preference regardless of the system setting", () => {
    const root = runScript(memoryStorage({ [THEME_STORAGE_KEY]: "dark" }), false);
    expect(root.attributes.get("data-theme")).toBe("dark");
    expect(root.style.colorScheme).toBe("dark");
  });

  it("follows a dark system setting when system is stored", () => {
    const root = runScript(memoryStorage({ [THEME_STORAGE_KEY]: "system" }), true);
    expect(root.attributes.get("data-theme")).toBe("dark");
  });

  it("follows a light system setting when nothing is stored", () => {
    const root = runScript(memoryStorage(), false);
    expect(root.attributes.get("data-theme")).toBe("light");
    expect(root.style.colorScheme).toBe("light");
  });

  it("follows the system setting without throwing when storage is blocked", () => {
    let root: ReturnType<typeof fakeRoot> | undefined;
    expect(() => {
      root = runScript(blockedStorage, true);
    }).not.toThrow();
    expect(root?.attributes.get("data-theme")).toBe("dark");
  });
});
