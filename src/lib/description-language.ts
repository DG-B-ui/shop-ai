import { z } from "zod";

// Language of generated descriptions: a per-shop setting, separate from the UI
// locale in src/i18n/routing.ts (docs/phase-1.md).
export const DESCRIPTION_LANGUAGES = ["ro", "en"] as const;

export type DescriptionLanguage = (typeof DESCRIPTION_LANGUAGES)[number];

export const DEFAULT_DESCRIPTION_LANGUAGE: DescriptionLanguage = "ro";

export const descriptionLanguageSchema = z.enum(DESCRIPTION_LANGUAGES);
