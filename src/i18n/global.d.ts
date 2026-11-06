import type messages from "../../messages/ro.json";
import type { routing } from "./routing";

// Typed locales and message keys for next-intl (ro.json is the source of truth).
declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
