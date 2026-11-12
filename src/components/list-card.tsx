import type { ComponentProps, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

// The mobile counterpart of a table whose rows are links: one card per item,
// the whole card clickable. The title is the only link (stretched over the
// card), so each item is one tab stop with one accessible name.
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
}: {
  href: ComponentProps<typeof Link>["href"];
  title: string;
  subtitle?: ReactNode;
  /** A small square image or icon, left of the text. */
  media?: ReactNode;
  /** Usually a StatusBadge, top right. */
  badge?: ReactNode;
  /** Secondary facts (SKU, price, date), below the title. */
  meta?: ReactNode;
}) {
  return (
    <li className="relative flex gap-3 rounded-xl border bg-card p-3 text-card-foreground transition-colors hover:bg-muted/50">
      {media && <div className="shrink-0">{media}</div>}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col">
            <Link
              href={href}
              className="font-medium outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
            >
              {title}
            </Link>
            {subtitle && <span className="text-sm text-muted-foreground">{subtitle}</span>}
          </div>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        {meta && (
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">{meta}</div>
        )}
      </div>
    </li>
  );
}
