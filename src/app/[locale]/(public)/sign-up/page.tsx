import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { Link } from "@/i18n/navigation";
import { ACCESS_REQUEST_URL } from "@/lib/contact";
import { cn, focusRing } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SignUp");
  return { title: t("title") };
}

export default function SignUpPage() {
  const t = useTranslations("SignUp");
  return (
    <AuthCard
      title={t("title")}
      footer={
        <p>
          {t("haveAccount")}{" "}
          <Link
            href="/sign-in"
            className={cn("rounded-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover", focusRing)}
          >
            {t("signInLink")}
          </Link>
        </p>
      }
    >
      <div className="flex flex-col gap-6">
        <p className="text-sm text-muted-foreground">
          {t.rich("inviteOnly", {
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
        <RedirectIfSignedIn />
        <SignUpForm />
        <p className="text-sm text-muted-foreground">
          {t("demoHint")}{" "}
          <Link
            href="/demo"
            className={cn("rounded-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover", focusRing)}
          >
            {t("demoLink")}
          </Link>
        </p>
        <p className="text-sm text-muted-foreground">
          {t("privacyHint")}{" "}
          <Link
            href="/privacy"
            className={cn("rounded-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover", focusRing)}
          >
            {t("privacyLink")}
          </Link>
          .
        </p>
      </div>
    </AuthCard>
  );
}
