"use client"

import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { useSyncExternalStore } from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

// Below md (Tailwind's 768px), the same breakpoint as the app's layouts.
const SMALL_SCREEN = "(max-width: 767.98px)"

function subscribeSmallScreen(onChange: () => void) {
  const query = window.matchMedia(SMALL_SCREEN)
  query.addEventListener("change", onChange)
  return () => query.removeEventListener("change", onChange)
}

const isSmallScreen = () => window.matchMedia(SMALL_SCREEN).matches

// The theme comes from our own ThemeProvider (src/components/theme), passed
// in as a prop, instead of shadcn's default next-themes hook. On phones the
// toasts show at the top: at the bottom they covered the buttons a toast
// is about (e.g. Aprobă / Editează after "Descriere generată").
const Toaster = ({ ...props }: ToasterProps) => {
  const small = useSyncExternalStore(subscribeSmallScreen, isSmallScreen, () => false)
  return (
    <Sonner
      position={small ? "top-center" : "bottom-right"}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
