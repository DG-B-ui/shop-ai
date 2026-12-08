import { useTranslations } from "next-intl";
import { ExternalTextLink } from "@/components/text-link";
import { Link } from "@/i18n/navigation";
import { PROFILE_URL, SHOW_SOURCE_LINK, SOURCE_URL } from "@/lib/contact";
import { cn, focusRing } from "@/lib/utils";

const FOOTER_LINK = cn("rounded-sm underline-offset-4 hover:text-foreground hover:underline", focusRing);

// Footer of the public pages (home, sign-in, sign-up, privacy).
export function SiteFooter() {
  const t = useTranslations("Footer");
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between">
        <nav aria-label={t("label")}>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            <li>
              <Link href="/privacy" className={FOOTER_LINK}>
                {t("privacy")}
              </Link>
            </li>
            <li>
              <Link href="/demo" className={FOOTER_LINK}>
                {t("demo")}
              </Link>
            </li>
            {SHOW_SOURCE_LINK && (
              <li>
                <a href={SOURCE_URL} target="_blank" rel="noopener noreferrer" className={FOOTER_LINK}>
                  {t("source")}
                </a>
              </li>
            )}
          </ul>
        </nav>
        <div className="flex flex-col gap-1 md:items-end">
          <p>
            {t.rich("builtBy", {
              link: (chunks) => <ExternalTextLink href={PROFILE_URL}>{chunks}</ExternalTextLink>,
            })}
          </p>
          <p>{t("portfolio")}</p>
        </div>
      </div>
    </footer>
  );
}
