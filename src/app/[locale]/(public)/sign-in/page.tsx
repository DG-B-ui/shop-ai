import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { SignInForm } from "@/components/auth/sign-in-form";
import { Link } from "@/i18n/navigation";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SignIn");
  return { title: t("title") };
}

export default function SignInPage() {
  const t = useTranslations("SignIn");
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-2xl font-semibold">{t("title")}</h1>
      <SignInForm />
      <p className="text-sm">
        {t("noAccount")}{" "}
        <Link href="/sign-up" className="font-medium underline">
          {t("signUpLink")}
        </Link>
      </p>
    </main>
  );
}
