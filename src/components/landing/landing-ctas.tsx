import { ArrowRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { ExternalTextLink, TEXT_LINK_CLASSES } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { ACCESS_REQUEST_URL } from "@/lib/contact";
import { cn } from "@/lib/utils";

// The landing page's calls to action (in the hero): the demo shop first
// (no account), then sign-up with an invite code, a way to get one, sign-in.
export function LandingCtas({ className }: { className?: string }) {
  const t = useTranslations("Landing");
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <Button asChild size="lg">
          <Link href="/demo">
            {t("demoCta")}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Button>
        <span className="text-sm text-muted-foreground">{t("demoHint")}</span>
      </div>
      <div className="flex flex-col gap-1.5 text-sm text-muted-foreground">
        <p>
          {t("inviteQuestion")}{" "}
          <Link href="/sign-up" className={TEXT_LINK_CLASSES}>
            {t("signUp")}
          </Link>
        </p>
        <p>
          {t("noCode")} <ExternalTextLink href={ACCESS_REQUEST_URL}>{t("askLinkedIn")}</ExternalTextLink>
        </p>
        <p>
          {t("haveAccount")}{" "}
          <Link href="/sign-in" className={TEXT_LINK_CLASSES}>
            {t("signIn")}
          </Link>
        </p>
      </div>
    </div>
  );
}
