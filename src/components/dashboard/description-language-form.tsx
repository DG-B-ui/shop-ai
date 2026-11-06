import { useTranslations } from "next-intl";
import { updateDescriptionLanguageAction } from "@/app/[locale]/dashboard/actions";
import {
  DESCRIPTION_LANGUAGES,
  type DescriptionLanguage,
} from "@/lib/description-language";

const OPTION_KEYS = {
  ro: "descriptionLanguageRo",
  en: "descriptionLanguageEn",
} as const satisfies Record<DescriptionLanguage, string>;

// The shop's description language setting. A plain form posting to a Server
// Action, so it works without client JavaScript.
export function DescriptionLanguageForm({ current }: { current: DescriptionLanguage }) {
  const t = useTranslations("Dashboard");

  return (
    <form action={updateDescriptionLanguageAction} className="flex flex-col gap-2">
      <label htmlFor="description-language" className="font-medium">
        {t("descriptionLanguage")}
      </label>
      <p id="description-language-hint" className="text-sm opacity-70">
        {t("descriptionLanguageHint")}
      </p>
      <div className="flex gap-2">
        {/* key: remount after a save so the default reflects the saved value. */}
        <select
          key={current}
          id="description-language"
          name="language"
          defaultValue={current}
          aria-describedby="description-language-hint"
          className="rounded border px-2 py-1"
        >
          {DESCRIPTION_LANGUAGES.map((language) => (
            <option key={language} value={language} lang={language}>
              {t(OPTION_KEYS[language])}
            </option>
          ))}
        </select>
        <button type="submit" className="rounded border px-3 py-1 font-medium">
          {t("save")}
        </button>
      </div>
    </form>
  );
}
