"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { confirmLeave } from "@/lib/leave-guard";

// Shared by the dashboard's sign-out button and the user menu.
export function useSignOut() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    // A page with unsaved changes (the description editor) asks first.
    if (!(await confirmLeave())) return;
    setPending(true);
    await authClient.signOut();
    router.push("/sign-in");
    // Drop the cached dashboard so going back does not show it.
    router.refresh();
  }

  return { signOut, pending };
}
