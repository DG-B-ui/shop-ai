"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Toaster } from "@/components/ui/sonner";
import {
  DARK_MEDIA_QUERY,
  DEFAULT_THEME_PREFERENCE,
  THEME_STORAGE_KEY,
  applyTheme,
  readStoredPreference,
  resolveTheme,
  writeStoredPreference,
  type ResolvedTheme,
  type ThemePreference,
} from "@/lib/theme";

type ThemeContextValue = {
  preference: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setPreference: (preference: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

// Same-tab changes; other tabs are covered by the "storage" event.
const CHANGE_EVENT = "shop-ai:theme-change";

// The last choice made in this tab, in case storage is blocked and can't hold it.
let memoryPreference: ThemePreference | null = null;

function getPreference(): ThemePreference {
  return memoryPreference ?? readStoredPreference(safeLocalStorage());
}

function safeLocalStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function subscribePreference(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key !== THEME_STORAGE_KEY) return;
    memoryPreference = null;
    onChange();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function getSystemPrefersDark(): boolean {
  return window.matchMedia(DARK_MEDIA_QUERY).matches;
}

function subscribeSystem(onChange: () => void) {
  const query = window.matchMedia(DARK_MEDIA_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

// The server can't know the preference; React renders these during
// hydration and then re-renders with the real values, so there is no
// hydration mismatch. The page colors are already right thanks to the
// inline script; only the toggle's icon catches up.
const serverPreference = () => DEFAULT_THEME_PREFERENCE;
const serverSystemDark = () => false;

export function ThemeProvider({ children }: { children: ReactNode }) {
  const preference = useSyncExternalStore(subscribePreference, getPreference, serverPreference);
  const systemDark = useSyncExternalStore(subscribeSystem, getSystemPrefersDark, serverSystemDark);
  const resolvedTheme = resolveTheme(preference, systemDark);

  // Applies changes, and re-applies after React's dev Strict Mode remount
  // clears the attribute the inline script set on <html>. Reads the live
  // values rather than the hydration snapshot, so it never flips the page
  // to the server default.
  useLayoutEffect(() => {
    applyTheme(document.documentElement, resolveTheme(getPreference(), getSystemPrefersDark()));
  }, [preference, systemDark]);

  const setPreference = useCallback((next: ThemePreference) => {
    memoryPreference = next;
    writeStoredPreference(safeLocalStorage(), next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  const value = useMemo(
    () => ({ preference, resolvedTheme, setPreference }),
    [preference, resolvedTheme, setPreference],
  );

  return (
    <ThemeContext value={value}>
      {children}
      <Toaster theme={resolvedTheme} />
    </ThemeContext>
  );
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}
