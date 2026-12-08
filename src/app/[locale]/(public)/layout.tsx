import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

// Home, sign-in, sign-up and privacy: the simple public header and footer.
// /dashboard pages use the app shell instead (dashboard/layout.tsx).
export default function PublicLayout({ children }: LayoutProps<"/[locale]">) {
  return (
    <>
      <SiteHeader />
      {children}
      <SiteFooter />
    </>
  );
}
