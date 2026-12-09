import type { ComponentProps, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

// The mobile counterpart of a table: one card per item. When the rows are
// links (href), the whole card is clickable: the title is the only link
// (stretched over the card), so each item is one tab stop with one accessible
// name. Without href (e.g. the import preview) the card is plain content.
//
//   <ListCardList label="Products">
//     <ListCard href="/x" title="…" subtitle="…" media={…} badge={…} meta={…} />
//   </ListCardList>

export function ListCardList({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <ul aria-label={label} className={cn("flex flex-col gap-3", className)}>
      {children}
    </ul>
  );
}

export function ListCard({
  href,
  title,
  subtitle,
  media,
  badge,
  meta,
  footer,
  className,
}: {
  /** Makes the whole card a link to it. */
  href?: ComponentProps<typeof Link>["href"];
  title: string;
  subtitle?: ReactNode;
  /** A small square image or icon, left of the text. */
  media?: ReactNode;
  /** Usually a StatusBadge, top right. */
  badge?: ReactNode;
  /** Secondary facts (SKU, price, date), below the title. */
  meta?: ReactNode;
  /** Full-width content under the rest (e.g. the import preview's issues). */
  footer?: ReactNode;
  /** E.g. a tint for a card with issues. */
  className?: string;
}) {
  return (
    <li
      className={cn(
        "relative flex flex-col gap-2 rounded-xl border bg-card p-3 text-card-foreground",
        href && "transition-colors hover:bg-muted/50",
        className,
      )}
    >
      <div className="flex gap-3">
        {media && <div className="shrink-0">{media}</div>}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col">
              {href ? (
                <Link
                  href={href}
                  className="font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
                >
                  {title}
                </Link>
              ) : (
                <span className="font-medium break-words">{title}</span>
              )}
              {subtitle && <span className="text-sm text-muted-foreground">{subtitle}</span>}
            </div>
            {badge && <div className="shrink-0">{badge}</div>}
          </div>
          {meta && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">{meta}</div>
          )}
        </div>
      </div>
      {footer}
    </li>
  );
}
