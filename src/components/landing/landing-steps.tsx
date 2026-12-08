import { useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { ThemedScreenshot, type LandingShot } from "./themed-screenshot";

const STEPS: { key: "import" | "generate" | "export"; shot: LandingShot }[] = [
  { key: "import", shot: "products" },
  { key: "generate", shot: "product" },
  { key: "export", shot: "export" },
];

// Import → generate → approve and export, each with a cropped demo-shop
// screenshot of the part that shows the step.
export function LandingSteps({ locale }: { locale: Locale }) {
  const t = useTranslations("Landing");
  return (
    <section id="steps" aria-labelledby="steps-title" className="flex flex-col gap-8">
      <h2 id="steps-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">
        {t("stepsTitle")}
      </h2>
      <ol className="flex flex-col gap-12">
        {STEPS.map(({ key, shot }, index) => (
          <li key={key} className="grid items-center gap-5 md:grid-cols-5 md:gap-8">
            <div className="flex flex-col gap-2 md:col-span-2">
              <span
                aria-hidden="true"
                className="flex size-8 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
              >
                {index + 1}
              </span>
              <h3 className="text-lg font-semibold">{t(`steps.${key}.title`)}</h3>
              <p className="leading-7 text-muted-foreground">{t(`steps.${key}.text`)}</p>
            </div>
            <ThemedScreenshot
              shot={shot}
              locale={locale}
              alt={t(`steps.${key}.alt`)}
              className="md:col-span-3"
            />
          </li>
        ))}
      </ol>
    </section>
  );
}
