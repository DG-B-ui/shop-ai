import { CircleCheckIcon, DownloadIcon, SparklesIcon, UploadIcon, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { SAMPLE_CSV_PATH } from "@/lib/import-file";

// A new account's empty shop (task 9, part 3): the three steps from an import
// to an approved, exported description, with direct links for the first one.
// Shown on the dashboard and on the empty product list.
export function OnboardingSteps() {
  const t = useTranslations("Onboarding");
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-5 rounded-xl border border-dashed p-6">
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-lg font-semibold">
          {t("title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("intro")}</p>
      </div>
      <ol className="flex flex-col gap-5">
        <Step
          number={1}
          icon={UploadIcon}
          title={t("import.title")}
          text={t("import.text")}
          actions={
            <>
              <Button asChild>
                <Link href="/dashboard/import">{t("import.link")}</Link>
              </Button>
              {/* A static file (public/samples/), for testers without their own export. */}
              <Button asChild variant="outline">
                <a href={SAMPLE_CSV_PATH} download>
                  <DownloadIcon aria-hidden="true" />
                  {t("import.sample")}
                </a>
              </Button>
            </>
          }
        />
        <Step number={2} icon={SparklesIcon} title={t("generate.title")} text={t("generate.text")} />
        <Step number={3} icon={CircleCheckIcon} title={t("approve.title")} text={t("approve.text")} />
      </ol>
    </section>
  );
}

function Step({
  number,
  icon: Icon,
  title,
  text,
  actions,
}: {
  number: number;
  icon: LucideIcon;
  title: string;
  text: string;
  actions?: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      {/* The number is in the list's own semantics; the badge only shows it. */}
      <span
        aria-hidden="true"
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-muted-foreground"
      >
        {number}
      </span>
      <div className="flex min-w-0 flex-col gap-1 pt-1.5">
        <h3 className="flex items-center gap-2 font-medium">
          <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
          {title}
        </h3>
        <p className="max-w-prose text-sm text-muted-foreground">{text}</p>
        {actions && <div className="mt-2 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </li>
  );
}
