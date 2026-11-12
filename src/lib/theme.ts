// Light / dark / system theme. The preference lives in localStorage so pages
// stay statically prerendered (the server never reads it); an inline script
// in <head> applies it before first paint, and ThemeProvider keeps it in sync
// afterwards. See node_modules/next/dist/docs/01-app/02-guides/
// preventing-flash-before-hydration.md.

export const THEME_PREFERENCES = ["light", "dark", "system"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "theme";
export const DARK_MEDIA_QUERY = "(prefers-color-scheme: dark)";
export const DEFAULT_THEME_PREFERENCE: ThemePreference = "system";

type StorageLike = Pick<Storage, "getItem" | "setItem">;
type ThemeRoot = {
  setAttribute(name: string, value: string): void;
  style: { colorScheme: string };
};

export function parseThemePreference(value: unknown): ThemePreference {
  return THEME_PREFERENCES.includes(value as ThemePreference)
    ? (value as ThemePreference)
    : DEFAULT_THEME_PREFERENCE;
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === "system") return systemPrefersDark ? "dark" : "light";
  return preference;
}

// Storage access can throw (blocked site data, private windows), so a failure
// means "no stored preference" rather than a broken page.
export function readStoredPreference(storage: StorageLike | null | undefined): ThemePreference {
  try {
    return parseThemePreference(storage?.getItem(THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_THEME_PREFERENCE;
  }
}

export function writeStoredPreference(
  storage: StorageLike | null | undefined,
  preference: ThemePreference,
): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // The choice still applies to this page; it just isn't remembered.
  }
}

export function applyTheme(root: ThemeRoot, theme: ResolvedTheme): void {
  root.setAttribute("data-theme", theme);
  root.style.colorScheme = theme;
}

// Plain ES5 so it runs as-is in any browser, before any bundle loads. Built
// from the constants above so it cannot drift from the provider.
export const THEME_INIT_SCRIPT = `(function(){var p=${JSON.stringify(DEFAULT_THEME_PREFERENCE)};try{var s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(${JSON.stringify(THEME_PREFERENCES)}.indexOf(s)!==-1)p=s}catch(e){}var d=p==="dark";if(p==="system"){try{d=window.matchMedia(${JSON.stringify(DARK_MEDIA_QUERY)}).matches}catch(e){}}var r=document.documentElement;r.setAttribute("data-theme",d?"dark":"light");r.style.colorScheme=d?"dark":"light"})()`;
