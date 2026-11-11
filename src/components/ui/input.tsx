import * as React from "react"
import { cn, focusRing } from "@/lib/utils"

// 44px tall below md (touch), 36px from md up. Text is 16px on mobile so
// iOS doesn't zoom into the field.
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-md border border-input bg-background px-3 py-1 text-base transition-colors selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:h-9 md:text-sm",
        "file:mr-3 file:inline-flex file:h-full file:cursor-pointer file:border-0 file:border-r file:border-input file:bg-transparent file:pr-3 file:text-sm file:font-medium file:text-foreground",
        focusRing,
        "aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
