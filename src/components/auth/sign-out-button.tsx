"use client";

import { LogOutIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Spinner } from "@/components/states/spinner";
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
      {pending ? <Spinner /> : <LogOutIcon aria-hidden="true" />}
      {pending ? t("signingOut") : t("signOut")}
    </Button>
  );
}
