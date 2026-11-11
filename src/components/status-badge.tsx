import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";

export type StatusTone = "success" | "info" | "warning" | "destructive" | "neutral";

// A status is always icon + text label + color, never color alone.
export function StatusBadge({
  tone,
  icon: Icon,
  children,
  className,
}: {
  tone: StatusTone;
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Badge variant={tone === "neutral" ? "secondary" : tone} className={className}>
      <Icon aria-hidden="true" />
      {children}
    </Badge>
  );
}
