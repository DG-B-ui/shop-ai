import { SiteHeader } from "@/components/site-header";

// Home, sign-in and sign-up: the simple public header. /dashboard pages use
// the app shell instead (dashboard/layout.tsx).
export default function PublicLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <>
      <SiteHeader />
      {children}
    </>
  );
}
