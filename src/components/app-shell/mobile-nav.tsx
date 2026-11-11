"use client";

import { MenuIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { AppLogo } from "./app-logo";
import { AppNav } from "./app-nav";

// Below lg: a hamburger opening the navigation in a sheet. The sheet also
// holds the language and theme toggles, which leave the header below sm.
// Radix unmounts the content while closed and returns focus to the trigger.
export function MobileNav({ className }: { className?: string }) {
  const t = useTranslations("Nav");
  const tHeader = useTranslations("Header");
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={t("openMenu")} className={className}>
          <MenuIcon aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" closeLabel={t("closeMenu")} className="w-72 gap-0 bg-sidebar p-0">
        <SheetHeader className="h-14 justify-center border-b border-sidebar-border px-4">
          <SheetTitle className="sr-only">{t("menuTitle")}</SheetTitle>
          <SheetDescription className="sr-only">{t("label")}</SheetDescription>
          <AppLogo href="/dashboard" className="self-start" />
        </SheetHeader>
        <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-3">
          <AppNav onNavigate={() => setOpen(false)} />
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-sidebar-border p-3 sm:hidden">
          <span className="text-sm text-muted-foreground">
            {tHeader("language")} · {tHeader("theme")}
          </span>
          <div className="flex items-center gap-1">
            <LocaleSwitcher />
            <ThemeToggle />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
