import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { BeforeAfter } from "@/components/landing/before-after";
import { LandingCtas } from "@/components/landing/landing-ctas";
import { LandingSteps } from "@/components/landing/landing-steps";
import { isLocale, routing, type Locale } from "@/i18n/routing";
import { localeAlternates, socialMetadata } from "@/lib/metadata";

// The landing page (task 9): static, no session or database read. The
// before/after comes from the committed demo fixtures.

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale: requested } = await params;
  const locale: Locale = isLocale(requested) ? requested : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "Landing" });
  const title = t("metaTitle");
  const description = t("metaDescription");
  return {
    title: { absolute: title },
    description,
    alternates: localeAlternates(locale, ""),
    ...socialMetadata({ locale, title, description, path: "", imageAlt: t("ogImageAlt") }),
  };
}

export default function Home() {
  const t = useTranslations("Landing");
  const locale = useLocale() as Locale;
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-20 px-4 py-12 sm:py-16 md:gap-24">
      <section aria-labelledby="hero-title" className="flex max-w-3xl flex-col gap-6">
        <p className="text-sm font-medium text-primary">{t("eyebrow")}</p>
        <h1 id="hero-title" className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
          {t("title")}
        </h1>
        <p className="text-lg leading-8 text-muted-foreground">{t("lead")}</p>
        <p className="font-medium">{t("value")}</p>
        <LandingCtas className="pt-2" />
      </section>

      <section aria-labelledby="problem-title" className="flex max-w-3xl flex-col gap-3">
        <h2 id="problem-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {t("problemTitle")}
        </h2>
        <p className="leading-7 text-muted-foreground">{t("problemText")}</p>
      </section>

      <LandingSteps locale={locale} />

      <BeforeAfter />
    </main>
  );
}
