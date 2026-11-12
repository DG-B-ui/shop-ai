import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Inline banners. Always give the banner an icon so the meaning isn't carried
// by color alone. There is no default role: pass role="alert" for errors that
// appear after an action and role="status" for non-urgent notices.
// Status variants are subtle: a light tint of the card, a colored border,
// colored icon and title; the body text stays the normal foreground.
const alertVariants = cva(
  "relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-lg border px-4 py-3 text-sm text-foreground has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-3 [&>svg]:size-4 [&>svg]:translate-y-0.5",
  {
    variants: {
      variant: {
        default:
          "bg-card [&>svg]:text-muted-foreground *:data-[slot=alert-description]:text-muted-foreground",
        info: "border-info/40 bg-info-muted [&>svg]:text-info *:data-[slot=alert-title]:text-info",
        success:
          "border-success/40 bg-success-muted [&>svg]:text-success *:data-[slot=alert-title]:text-success",
        warning:
          "border-warning/40 bg-warning-muted [&>svg]:text-warning *:data-[slot=alert-title]:text-warning",
        destructive:
          "border-destructive/40 bg-destructive-muted [&>svg]:text-destructive *:data-[slot=alert-title]:text-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      data-variant={variant}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn("col-start-2 min-h-4 font-medium tracking-tight", className)}
      {...props}
    />
  )
}

// Foreground text (muted in the default variant).
function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "col-start-2 grid justify-items-start gap-1 text-sm [&_p]:leading-relaxed",
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription }
