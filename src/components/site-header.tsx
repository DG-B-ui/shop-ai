import { AppLogo } from "./app-shell/app-logo";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeToggle } from "./theme/theme-toggle";

export function SiteHeader() {
  return (
    <header className="border-b">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-2 px-4">
        <AppLogo />
        <div className="flex items-center gap-1">
          <LocaleSwitcher compactOnMobile />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
