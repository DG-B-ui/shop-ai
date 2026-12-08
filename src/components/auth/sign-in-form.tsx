"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { authErrorKey } from "@/lib/auth-errors";
import { AuthField } from "./auth-field";
import { AuthError, AuthSubmit } from "./auth-form-parts";
import { useResetWhenHidden } from "./use-reset-when-hidden";

export function SignInForm() {
  const t = useTranslations("SignIn");
  const tFields = useTranslations("AuthFields");
  const tErrors = useTranslations("AuthErrors");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const { formProps: resetWhenHidden } = useResetWhenHidden(() => {
    setPending(false);
    setError(null);
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    const { error } = await authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
    });

    if (error) {
      setError(tErrors(authErrorKey(error.code)));
      setPending(false);
      return;
    }
    router.push("/dashboard");
  }

  return (
    // method="post": a native submit before hydration never puts the fields in the URL.
    <form method="post" {...resetWhenHidden} onSubmit={handleSubmit} className="flex flex-col gap-4">
      <AuthField label={tFields("email")} name="email" type="email" autoComplete="email" />
      <AuthField
        label={tFields("password")}
        name="password"
        type="password"
        autoComplete="current-password"
      />
      {error && <AuthError message={error} />}
      <AuthSubmit label={t("submit")} pending={pending} />
    </form>
  );
}
