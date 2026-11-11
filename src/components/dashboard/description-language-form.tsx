import { useTranslations } from "next-intl";
import { updateDescriptionLanguageAction } from "@/app/[locale]/dashboard/actions";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  DESCRIPTION_LANGUAGES,
  type DescriptionLanguage,
} from "@/lib/description-language";
import { SaveButton } from "./save-button";

const OPTION_KEYS = {
  ro: "descriptionLanguageRo",
  en: "descriptionLanguageEn",
} as const satisfies Record<DescriptionLanguage, string>;

// The shop's description language setting. A plain form posting to a Server
// Action, so it works without client JavaScript; with JavaScript the save
// button adds a pending spinner and a "saved" toast.
export function DescriptionLanguageForm({ current }: { current: DescriptionLanguage }) {
  const t = useTranslations("Dashboard");

  return (
    <form action={updateDescriptionLanguageAction} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="description-language">{t("descriptionLanguage")}</Label>
        <p id="description-language-hint" className="text-sm text-muted-foreground">
          {t("descriptionLanguageHint")}
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {/* key: remount after a save so the default reflects the saved value. */}
        <NativeSelect
          key={current}
          id="description-language"
          name="language"
          defaultValue={current}
          aria-describedby="description-language-hint"
          wrapperClassName="w-full sm:w-48"
        >
          {DESCRIPTION_LANGUAGES.map((language) => (
            <NativeSelectOption key={language} value={language} lang={language}>
              {t(OPTION_KEYS[language])}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <SaveButton label={t("save")} savedMessage={t("saved")} />
      </div>
    </form>
  );
}
