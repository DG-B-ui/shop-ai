import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { AuthCard } from "@/components/auth/auth-card";
import { SignUpForm } from "@/components/auth/sign-up-form";
import { Link } from "@/i18n/navigation";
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
      <SignUpForm />
    </AuthCard>
  );
}
