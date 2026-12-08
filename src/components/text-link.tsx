import type { ReactNode } from "react";
import { cn, focusRing } from "@/lib/utils";

// The underlined primary-colored inline link of the public pages.
export const TEXT_LINK_CLASSES = cn(
  "rounded-sm font-medium text-primary underline underline-offset-4 hover:text-primary-hover",
  focusRing,
);

// A link that leaves the site, in a new tab.
export function ExternalTextLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn(TEXT_LINK_CLASSES, className)}>
      {children}
    </a>
  );
}
