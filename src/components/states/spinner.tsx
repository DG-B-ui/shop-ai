import { Loader2Icon } from "lucide-react";
import { cn } from "@/lib/utils";

// Decorative: pair it with visible text ("Importing…") or an aria-busy region.
export function Spinner({ className }: { className?: string }) {
  return (
    <Loader2Icon
      aria-hidden="true"
      className={cn("size-4 animate-spin motion-reduce:animate-none", className)}
    />
  );
}
