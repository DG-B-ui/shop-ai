"use client";

import { LogOutIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useSignOut } from "./use-sign-out";

export function SignOutButton() {
  const t = useTranslations("Dashboard");
  const { signOut, pending } = useSignOut();

  return (
    <Button
      type="button"
      variant="outline"
      onClick={signOut}
      disabled={pending}
      className="self-start"
    >
      <LogOutIcon aria-hidden="true" />
      {t("signOut")}
    </Button>
  );
}
