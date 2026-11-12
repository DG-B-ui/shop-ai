import { LoadingState, TableSkeleton } from "@/components/states/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

// Fallback while the product list streams in: tabs, toolbar, then the table
// (md and up) or cards (below md).
export function ProductListSkeleton() {
  return (
    <LoadingState>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-12 w-full max-w-lg rounded-lg md:h-10" />
        <div className="flex flex-col gap-3 sm:flex-row">
          <Skeleton className="h-11 w-full sm:max-w-sm md:h-9" />
          <Skeleton className="h-11 w-full sm:w-48 md:h-9" />
        </div>
        <div className="hidden md:block">
          <TableSkeleton rows={8} columns={6} />
        </div>
        <div className="flex flex-col gap-3 md:hidden">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex gap-3 rounded-xl border p-3">
              <Skeleton className="size-12 shrink-0" />
              <div className="flex flex-1 flex-col gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </LoadingState>
  );
}
