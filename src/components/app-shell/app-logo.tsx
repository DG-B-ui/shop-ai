import { SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn, focusRing } from "@/lib/utils";

export function AppLogo({ href = "/", className }: { href?: "/" | "/dashboard"; className?: string }) {
  const t = useTranslations("Header");
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2 rounded-md font-semibold tracking-tight", focusRing, className)}
    >
      <span className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
        <SparklesIcon aria-hidden="true" className="size-4" />
      </span>
      {t("home")}
    </Link>
  );
}
