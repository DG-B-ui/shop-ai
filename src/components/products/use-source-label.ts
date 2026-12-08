import { useTranslations } from "next-intl";
import type { DescriptionSource } from "@/lib/description-source";
import { modelDisplayName } from "@/lib/model-name";

// Where a version came from, for the history list and the version line:
// "Generated with Claude Haiku 5.5", "Edited from version 2", "Sample text".
export function useSourceLabel() {
  const t = useTranslations("Review.source");
  return ({
    source,
    model,
    parentVersion,
  }: {
    source: DescriptionSource;
    model: string | null;
    parentVersion: number | null;
  }): string => {
    switch (source) {
      case "generated":
        return t("generated", { model: model ? modelDisplayName(model) : "?" });
      case "edited":
        return parentVersion === null ? t("editedUnknown") : t("edited", { version: parentVersion });
      case "sample":
        return t("sample");
    }
  };
}
