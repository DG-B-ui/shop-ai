"use client";

import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

// Rendered by the sign-in and sign-up pages: sends a signed-in user on to the
// dashboard (task 9). src/proxy.ts does this for every request, but with Cache
// Components a page left by navigation is kept in a hidden <Activity>, and
// Back shows it again with no request, so the proxy never runs. Effects run
// again when Activity shows the page, so this check does too.
//
// - It asks the server (get-session), so a stale cookie never sends anyone to
//   the dashboard from here.
// - replace, not push: Back from the dashboard doesn't land here again.
// - The form shown meanwhile is empty: useResetWhenHidden emptied it when the
//   page was hidden after the successful sign-in.
// - After sign-out (a full page load) the session is gone, so the page stays.
export function RedirectIfSignedIn() {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    void authClient.getSession().then(({ data }) => {
      if (active && data) router.replace("/dashboard");
    });
    return () => {
      active = false;
    };
  }, [router]);

  return null;
}
