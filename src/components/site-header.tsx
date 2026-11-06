import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "./locale-switcher";

export function SiteHeader() {
  const t = useTranslations("Header");
  return (
    <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-4">
      <Link href="/" className="font-semibold">
        {t("home")}
      </Link>
      <LocaleSwitcher />
    </header>
  );
}
