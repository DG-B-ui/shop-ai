"use client";

import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";
import { authErrorKey } from "@/lib/auth-errors";
import { AuthField, submitButtonClass } from "./auth-field";

export function SignUpForm() {
  const t = useTranslations("SignUp");
  const tFields = useTranslations("AuthFields");
  const tErrors = useTranslations("AuthErrors");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    const { error } = await authClient.signUp.email({
      name: String(form.get("name")),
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <AuthField label={tFields("name")} name="name" autoComplete="name" />
      <AuthField label={tFields("email")} name="email" type="email" autoComplete="email" />
      <AuthField
        label={tFields("password")}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
      />
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className={submitButtonClass}>
        {t("submit")}
      </button>
    </form>
  );
}
