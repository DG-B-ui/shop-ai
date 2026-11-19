import { TriangleAlertIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { bulletsCount, fieldCount, type LimitedField } from "@/lib/description-limits";
import { cn } from "@/lib/utils";

// "54 / 70" next to a description field. Past the limit it turns warning
// colored, with an icon and screen-reader text, so it never relies on color.
export function CharCount({ field, text }: { field: LimitedField; text: string }) {
  const t = useTranslations("ProductPage");
  const { count, limit, over } = fieldCount(field, text);
  return (
    <CountText warn={over} warnLabel={t("overLimit")}>
      {t("charCount", { count, limit })}
    </CountText>
  );
}

// "4 points (3–6)". While the bullets are still being written, too few is
// expected, so only too many warns.
export function BulletsCount({ count, live = false }: { count: number; live?: boolean }) {
  const t = useTranslations("ProductPage");
  const { min, max, outOfRange } = bulletsCount(count);
  const warn = live ? count > max : outOfRange;
  return (
    <CountText warn={warn} warnLabel={t("overLimit")}>
      {t("bulletsCount", { count, min, max })}
    </CountText>
  );
}

function CountText({ warn, warnLabel, children }: { warn: boolean; warnLabel: string; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-sm text-xs tabular-nums",
        // warning on warning-muted is an AA pair in both themes.
        warn ? "bg-warning-muted px-1.5 py-0.5 font-medium text-warning" : "text-muted-foreground",
      )}
    >
      {warn && <TriangleAlertIcon aria-hidden="true" className="size-3.5" />}
      {children}
      {warn && <span className="sr-only">({warnLabel})</span>}
    </span>
  );
}
