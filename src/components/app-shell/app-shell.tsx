import { Suspense, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { LocaleSwitcher, LocaleSwitcherSkeleton } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AppLogo } from "./app-logo";
import { AppNav, AppNavLinks } from "./app-nav";
import { MobileNav } from "./mobile-nav";

type AppShellProps = {
  children: ReactNode;
  /** Header, left: the shop name (request-time data, wrap it in Suspense). */
  shop: ReactNode;
  /** Header, right: the user menu (request-time data, wrap it in Suspense). */
  account: ReactNode;
};

// The layout of every /dashboard page: sidebar from lg, hamburger + sheet
// below. Presentational, so the dev styleguide can render it with sample data.
export function AppShell({ children, shop, account }: AppShellProps) {
  const t = useTranslations("Nav");

  return (
    <div className="flex min-h-svh flex-1">
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t("skipToContent")}
      </a>

      {/* Fixed, not sticky: always the full viewport height whatever the
          page length, with the content column offset by its width. */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex">
        <div className="flex h-14 shrink-0 items-center border-b border-sidebar-border px-4">
          <AppLogo href="/dashboard" />
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {/* usePathname suspends on pages with a dynamic param (product page). */}
          <Suspense fallback={<AppNavLinks pathname={null} />}>
            <AppNav />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background px-2 sm:px-4 lg:px-6">
          <MobileNav className="lg:hidden" />
          <div className="flex min-w-0 flex-1 items-center">{shop}</div>
          <div className="hidden items-center gap-1 sm:flex">
            <Suspense fallback={<LocaleSwitcherSkeleton />}>
              <LocaleSwitcher />
            </Suspense>
            <ThemeToggle />
          </div>
          {account}
        </header>

        {/* min-w-0 keeps wide tables scrolling inside their own box instead of
            widening the page. */}
        <main id="content" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
