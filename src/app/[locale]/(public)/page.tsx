import { ArrowRightIcon, SparklesIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default function Home() {
  const t = useTranslations("Home");
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-16 sm:items-center sm:text-center">
      <span className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <SparklesIcon aria-hidden="true" className="size-6" />
      </span>
      <h1 className="text-4xl font-semibold tracking-tight">shop-ai</h1>
      <p className="text-lg leading-8 text-muted-foreground">{t("intro")}</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button asChild size="lg">
          <Link href="/sign-up">{t("signUp")}</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/sign-in">{t("signIn")}</Link>
        </Button>
      </div>
      {/* The public read-only demo shop (task 7.5): no account needed. */}
      <div>
        <Button asChild variant="link" className="px-0">
          <Link href="/demo">
            {t("demoLink")}
            <ArrowRightIcon aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </main>
  );
}
