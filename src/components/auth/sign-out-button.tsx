"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  const t = useTranslations("Dashboard");
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setPending(true);
    await authClient.signOut();
    router.push("/sign-in");
    // Drop the cached dashboard so going back does not show it.
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      className="self-start rounded-md border border-black/15 px-4 py-2 font-medium disabled:opacity-60 dark:border-white/20"
    >
      {t("signOut")}
    </button>
  );
}
