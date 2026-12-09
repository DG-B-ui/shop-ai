import { CircleCheckIcon, DownloadIcon, SparklesIcon, UploadIcon, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import type { NextAction } from "@/lib/next-action";

type ShopAction = Exclude<NextAction, { kind: "empty" }>;

const ICONS: Record<ShopAction["kind"], LucideIcon> = {
  none: SparklesIcon,
  draft: CircleCheckIcon,
  export: DownloadIcon,
};

// The dashboard once the shop has products: the next useful step with its
// real count (nextAction), then importing more products.
export function NextActionCard({ next }: { next: ShopAction }) {
  const t = useTranslations("Dashboard");
  const titleId = useId();

  return (
    <section aria-labelledby={titleId}>
      <Card>
        <CardHeader>
          <h2 id={titleId} className="text-lg leading-none font-semibold">
            {t("nextTitle")}
          </h2>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col divide-y">
            <ActionRow
              icon={ICONS[next.kind]}
              title={t(`next.${next.kind}.title`, { count: next.count })}
              text={t(`next.${next.kind}.text`)}
              action={
                <Button asChild>
                  <Link href={next.href}>{t(`next.${next.kind}.link`)}</Link>
                </Button>
              }
            />
            <ActionRow
              icon={UploadIcon}
              title={t("importCardTitle")}
              text={t("importCardText")}
              action={
                <Button asChild variant="outline">
                  <Link href="/dashboard/import">{t("importLink")}</Link>
                </Button>
              }
            />
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}

function ActionRow({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="font-medium">{title}</h3>
          <p className="text-sm text-muted-foreground">{text}</p>
        </div>
      </div>
      <div className="shrink-0 sm:ml-4">{action}</div>
    </li>
  );
}
