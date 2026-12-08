import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { SignInForm } from "@/components/auth/sign-in-form";
import { Link } from "@/i18n/navigation";
import { cn, focusRing } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SignIn");
  return { title: t("title") };
}

export default function SignInPage() {
  const t = useTranslations("SignIn");
  return (
    <AuthCard
      title={t("title")}
      footer={
        <p>
          {t("noAccount")}{" "}
          <Link
            href="/sign-up"
            className={cn("rounded-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover", focusRing)}
          >
            {t("signUpLink")}
          </Link>
        </p>
      }
    >
      <RedirectIfSignedIn />
      <SignInForm />
    </AuthCard>
  );
}
