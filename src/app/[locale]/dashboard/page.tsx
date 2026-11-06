import type { Metadata } from "next";
import { headers } from "next/headers";
import { getLocale } from "next-intl/server";
import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { redirect } from "@/i18n/navigation";
import { auth } from "@/server/auth";
import { getShopForOwner } from "@/server/services/shops";

export const metadata: Metadata = { title: "Panou de control" };

export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-4 py-16">
      <h1 className="text-2xl font-semibold">Panou de control</h1>
      {/* headers() is request-time data, so with cacheComponents it streams inside Suspense. */}
      <Suspense fallback={<p>Se încarcă…</p>}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

// The real auth check; src/proxy.ts only redirects early when there is no cookie.
async function DashboardContent() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return redirect({ href: "/sign-in", locale: await getLocale() });
  }
  const shop = await getShopForOwner(session.user.id);

  return (
    <section className="flex flex-col gap-4">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        <dt className="font-medium">Email</dt>
        <dd>{session.user.email}</dd>
        <dt className="font-medium">Magazin</dt>
        <dd>{shop?.name ?? "—"}</dd>
      </dl>
      <SignOutButton />
    </section>
  );
}
