import * as React from "react"
import { cn, focusRing } from "@/lib/utils"

// From `shadcn@4.23.0 add textarea`, restyled to match Input (tokens, focusRing).
// The CLI also added the npm package "cn"; it was removed: cn comes from lib/utils.
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-base transition-colors selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        focusRing,
        "aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
