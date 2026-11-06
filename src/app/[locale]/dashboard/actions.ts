"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { localeFromCookieHeader } from "@/i18n/api-locale";
import { redirect } from "@/i18n/navigation";
import { descriptionLanguageSchema } from "@/lib/description-language";
import { auth } from "@/server/auth";
import { updateDescriptionLanguage } from "@/server/services/shops";

// Sets the description language of the signed-in owner's shop. Server Actions
// cannot use next/root-params, so the UI locale for the redirect comes from
// the NEXT_LOCALE cookie, as in the route handlers.
export async function updateDescriptionLanguageAction(formData: FormData) {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) {
    return redirect({
      href: "/sign-in",
      locale: localeFromCookieHeader(requestHeaders.get("cookie")),
    });
  }

  const language = descriptionLanguageSchema.parse(formData.get("language"));
  await updateDescriptionLanguage(session.user.id, language);
  refresh();
}
