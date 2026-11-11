import { StoreIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

// Rendered once on the page (the dashboard doesn't repeat it).
export function ShopName({ name }: { name: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <StoreIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate text-sm font-medium">{name}</span>
    </div>
  );
}

export function ShopNameSkeleton() {
  return <Skeleton className="h-5 w-32" />;
}

export function UserMenuSkeleton() {
  return <Skeleton className="size-8 rounded-full" />;
}
