import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn, focusRing } from "@/lib/utils"
import { Slot } from "radix-ui"

// Sizes are 44px tall below md (touch targets), compact from md up.
const buttonVariants = cva(
  cn(
    "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
    focusRing
  ),
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground",
        outline:
          "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        // Destructive is an outline by default so it never competes with the
        // terracotta primary; it fills with the deep solid red (white text)
        // only on hover/press.
        destructive:
          "border border-destructive bg-transparent text-destructive hover:border-destructive-solid hover:bg-destructive-solid hover:text-destructive-foreground active:bg-destructive-solid-hover",
        // Solid: only for the confirm button of a destructive dialog.
        "destructive-solid":
          "bg-destructive-solid text-destructive-foreground hover:bg-destructive-solid-hover",
        link: "h-auto px-0 text-primary underline underline-offset-4 hover:text-primary-hover",
      },
      size: {
        default: "h-11 px-4 has-[>svg]:px-3 md:h-9",
        sm: "h-11 gap-1.5 px-3 has-[>svg]:px-2.5 md:h-8",
        lg: "h-11 px-6 has-[>svg]:px-4 md:h-10",
        icon: "size-11 md:size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
