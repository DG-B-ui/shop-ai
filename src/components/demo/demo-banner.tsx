import { EyeIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { ACCESS_REQUEST_URL } from "@/lib/contact";
import { cn, focusRing } from "@/lib/utils";

// Top of every demo page: what this is (a read-only demo shop), what to try in
// three steps, and how to get an account.
export function DemoBanner() {
  const t = useTranslations("Demo");
  return (
    <section
      aria-labelledby="demo-banner-title"
      className="flex flex-col gap-3 rounded-xl border border-info/40 bg-info-muted p-4 text-sm sm:p-5"
    >
      <h2 id="demo-banner-title" className="flex items-center gap-2 text-base font-semibold text-info">
        <EyeIcon aria-hidden="true" className="size-5 shrink-0" />
        {t("bannerTitle")}
      </h2>
      <p className="text-foreground">{t("bannerText")}</p>
      <div className="flex flex-col gap-1.5">
        <h3 className="sr-only">{t("stepsLabel")}</h3>
        <ol className="flex flex-col gap-1.5 md:flex-row md:flex-wrap md:gap-x-6">
          {(["step1", "step2", "step3"] as const).map((step, index) => (
            <li key={step} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="flex size-5 shrink-0 items-center justify-center rounded-full border border-info bg-background text-xs font-semibold text-info"
              >
                {index + 1}
              </span>
              {t(step)}
            </li>
          ))}
        </ol>
      </div>
      <p className="text-muted-foreground">
        {t.rich("cta", {
          link: (chunks) => (
            <a
              href={ACCESS_REQUEST_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={cn("rounded-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover", focusRing)}
            >
              {chunks}
            </a>
          ),
        })}
      </p>
    </section>
  );
}
