"use client";

import { MonitorIcon, MoonIcon, SunIcon, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { THEME_PREFERENCES, parseThemePreference, type ThemePreference } from "@/lib/theme";
import { useTheme } from "./theme-provider";

const OPTIONS: Record<ThemePreference, { icon: LucideIcon; labelKey: "themeLight" | "themeDark" | "themeSystem" }> = {
  light: { icon: SunIcon, labelKey: "themeLight" },
  dark: { icon: MoonIcon, labelKey: "themeDark" },
  system: { icon: MonitorIcon, labelKey: "themeSystem" },
};

// Light / dark / system. The trigger names the current choice, so the state
// is in the accessible name and the icon, not just the colors on screen.
export function ThemeToggle() {
  const t = useTranslations("Header");
  const { preference, setPreference } = useTheme();
  const current = OPTIONS[preference];
  const CurrentIcon = current.icon;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("themeCurrent", { theme: t(current.labelKey) })}
        >
          <CurrentIcon aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>{t("theme")}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup
          value={preference}
          onValueChange={(value) => setPreference(parseThemePreference(value))}
        >
          {THEME_PREFERENCES.map((option) => {
            const Icon = OPTIONS[option].icon;
            return (
              <DropdownMenuRadioItem key={option} value={option}>
                <Icon aria-hidden="true" />
                {t(OPTIONS[option].labelKey)}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
