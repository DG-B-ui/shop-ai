import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { ShopName, ShopNameSkeleton, UserMenuSkeleton } from "@/components/app-shell/shop-name";
import { UserMenu } from "@/components/app-shell/user-menu";
import { auth } from "@/server/auth";
import { getShopForOwner } from "@/server/services/shops";

// Private pages: never indexed.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

// The shell is static; only the shop name and the user menu read the
// session, so they stream inside Suspense (Cache Components). Each page still
// checks the session itself; that check is the real guard.
export default function DashboardLayout({ children }: LayoutProps<"/[locale]/dashboard">) {
  return (
    <AppShell
      shop={
        <Suspense fallback={<ShopNameSkeleton />}>
          <HeaderShop />
        </Suspense>
      }
      account={
        <Suspense fallback={<UserMenuSkeleton />}>
          <HeaderAccount />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}

async function HeaderShop() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const shop = await getShopForOwner(session.user.id);
  return <ShopName name={shop?.name ?? "—"} />;
}

async function HeaderAccount() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  return <UserMenu name={session.user.name} email={session.user.email} />;
}
