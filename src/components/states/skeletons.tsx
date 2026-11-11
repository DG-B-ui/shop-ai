import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

// Wraps skeletons so screen readers hear one "Loading…" instead of nothing.
export function LoadingState({
  children,
  label,
  className,
}: {
  children: ReactNode;
  /** Defaults to States.loading. */
  label?: string;
  className?: string;
}) {
  const t = useTranslations("States");
  return (
    <div role="status" aria-live="polite" className={cn("flex flex-col gap-6", className)}>
      <span className="sr-only">{label ?? t("loading")}</span>
      <div aria-hidden="true" className="contents">
        {children}
      </div>
    </div>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-7 w-48" />
      <Skeleton className="h-4 w-full max-w-md" />
    </div>
  );
}

export function CardSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {Array.from({ length: lines }, (_, i) => (
          <Skeleton key={i} className={cn("h-4", i === lines - 1 ? "w-2/3" : "w-full")} />
        ))}
      </CardContent>
    </Card>
  );
}

export function TableSkeleton({ rows = 5, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="flex flex-col overflow-hidden rounded-md border">
      {Array.from({ length: rows + 1 }, (_, row) => (
        <div
          key={row}
          className={cn("flex gap-4 border-b px-3 py-3 last:border-b-0", row === 0 && "bg-muted")}
        >
          {Array.from({ length: columns }, (_, column) => (
            <Skeleton
              key={column}
              className={cn("h-4 flex-1", row === 0 && "bg-border", column === 0 && "max-w-12")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
