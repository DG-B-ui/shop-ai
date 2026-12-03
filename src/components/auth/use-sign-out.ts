"use client";

import { useLocale } from "next-intl";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { confirmLeave } from "@/lib/leave-guard";

// Shared by the dashboard's sign-out button and the user menu.
export function useSignOut() {
  const locale = useLocale();
  const [pending, setPending] = useState(false);

  async function signOut() {
    // A page with unsaved changes (the description editor) asks first.
    if (!(await confirmLeave())) return;
    setPending(true);
    await authClient.signOut();
    // A full page load, not router.push: with Cache Components the app keeps
    // up to 3 routes alive in a hidden <Activity>, so a client navigation
    // would keep the signed-out user's pages (products, import preview,
    // drafts, this pending flag) in the document. Reloading drops them all.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload is the point (see above)
    window.location.assign(`/${locale}/sign-in`);
  }

  return { signOut, pending };
}
