import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeToggle } from "./theme/theme-toggle";

export function SiteHeader() {
  const t = useTranslations("Header");
  return (
    <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-4">
      <Link href="/" className="font-semibold">
        {t("home")}
      </Link>
      <div className="flex items-center gap-2">
        <LocaleSwitcher />
        <ThemeToggle />
      </div>
    </header>
  );
}
