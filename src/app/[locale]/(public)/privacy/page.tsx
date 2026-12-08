import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { ExternalTextLink } from "@/components/text-link";
import { isLocale, routing, type Locale } from "@/i18n/routing";
import { ACCESS_REQUEST_URL } from "@/lib/contact";
import { localeAlternates, socialMetadata } from "@/lib/metadata";

// What shop-ai stores and who processes it (task 9). Static. Keep it in step
// with the code: the auth tables (src/server/db/auth-schema.ts), the cookies
// (Better Auth's session cookie, NEXT_LOCALE) and the services that call out.

export async function generateMetadata({ params }: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const { locale: requested } = await params;
  const locale: Locale = isLocale(requested) ? requested : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "Privacy" });
  const tLanding = await getTranslations({ locale, namespace: "Landing" });
  const title = t("title");
  const description = t("metaDescription");
  return {
    title,
    description,
    alternates: localeAlternates(locale, "/privacy"),
    ...socialMetadata({ locale, title, description, path: "/privacy", imageAlt: tLanding("ogImageAlt") }),
  };
}

const SECTIONS = [
  ["storeTitle", "store"],
  ["processorsTitle", "processors"],
  ["cookiesTitle", "cookies"],
] as const;

export default function PrivacyPage() {
  const t = useTranslations("Privacy");
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-4 py-12 sm:py-16">
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="leading-7 text-muted-foreground">{t("intro")}</p>
      </div>
      {SECTIONS.map(([title, text]) => (
        <section key={title} className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t(title)}</h2>
          <p className="leading-7">{t(text)}</p>
        </section>
      ))}
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">{t("deletionTitle")}</h2>
        <p className="leading-7">
          {t.rich("deletion", {
            link: (chunks) => <ExternalTextLink href={ACCESS_REQUEST_URL}>{chunks}</ExternalTextLink>,
          })}
        </p>
      </section>
    </main>
  );
}
