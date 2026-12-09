import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AppLogo } from "@/components/app-shell/app-logo";
import { DemoBanner } from "@/components/demo/demo-banner";
import { DemoNav, DemoNavLinks } from "@/components/demo/demo-nav";
import { LocaleSwitcher, LocaleSwitcherSkeleton } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn, focusRing } from "@/lib/utils";

// The public read-only demo shop (task 7.5): no account, no session. The
// pages only call read services with the demo shop's id (getDemoShop), and
// every write service refuses that shop anyway (assertShopWritable).
export default function DemoLayout({ children }: LayoutProps<"/[locale]/demo">) {
  const t = useTranslations("Demo");
  const tNav = useTranslations("Nav");
  return (
    <div className="flex min-h-svh flex-1 flex-col">
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {tNav("skipToContent")}
      </a>
      <header className="border-b px-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-2">
          <AppLogo />
          <div className="flex items-center gap-1">
            {/* usePathname suspends on the product page (a dynamic segment). */}
            <Suspense fallback={<LocaleSwitcherSkeleton compactOnMobile />}>
              <LocaleSwitcher compactOnMobile />
            </Suspense>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="content" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
          <DemoBanner />
          <Suspense fallback={<DemoNavLinks pathname={null} />}>
            <DemoNav />
          </Suspense>
          {children}
        </div>
      </main>

      <footer className="border-t px-4 sm:px-6 lg:px-8">
        <p className="mx-auto w-full max-w-6xl py-4 text-sm text-muted-foreground">
          {t.rich("photoCredit", {
            link: (chunks) => (
              <a
                href="https://commons.wikimedia.org/"
                target="_blank"
                rel="noopener noreferrer"
                className={cn("rounded-sm underline underline-offset-4 hover:text-foreground", focusRing)}
              >
                {chunks}
              </a>
            ),
          })}
        </p>
      </footer>
    </div>
  );
}
