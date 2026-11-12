import { THEME_INIT_SCRIPT } from "@/lib/theme";

// Runs while the browser parses <head>, before first paint, so a stored dark
// theme never flashes light. On the client the type is text/plain: React
// warns about rendering executable scripts, and the script only needs to run
// on a full page load (the pattern from Next's "preventing flash" guide).
export function ThemeScript() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
    />
  );
}
