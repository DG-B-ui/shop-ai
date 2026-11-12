import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

type Href = ComponentProps<typeof Link>["href"];

// "1–25 of 200" plus previous/next links. At either end the link is a
// disabled button, so the layout doesn't shift.
export function Pagination({
  page,
  pageSize,
  total,
  hrefForPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  hrefForPage: (page: number) => Href;
}) {
  const t = useTranslations("Pagination");
  const format = useFormatter();
  if (total === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const lastPage = Math.ceil(total / pageSize);

  return (
    <nav aria-label={t("label")} className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {t("range", { from: format.number(from), to: format.number(to), total: format.number(total) })}
      </p>
      {lastPage > 1 && (
        <div className="flex gap-2">
          <PageLink href={page > 1 ? hrefForPage(page - 1) : null} rel="prev">
            <ChevronLeftIcon aria-hidden="true" />
            {t("previous")}
          </PageLink>
          <PageLink href={page < lastPage ? hrefForPage(page + 1) : null} rel="next">
            {t("next")}
            <ChevronRightIcon aria-hidden="true" />
          </PageLink>
        </div>
      )}
    </nav>
  );
}

function PageLink({
  href,
  rel,
  children,
}: {
  href: Href | null;
  rel: "prev" | "next";
  children: ReactNode;
}) {
  if (!href) {
    return (
      <Button variant="outline" size="sm" disabled>
        {children}
      </Button>
    );
  }
  return (
    <Button variant="outline" size="sm" asChild>
      <Link href={href} rel={rel}>
        {children}
      </Link>
    </Button>
  );
}
