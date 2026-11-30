import { headers } from "next/headers";
import { apiTranslator, localeFromCookieHeader } from "@/i18n/api-locale";
import { auth } from "@/server/auth";
import { exportShopifyCsv } from "@/server/services/shopify-export";
import { getShopForOwner } from "@/server/services/shops";

// Downloads the Shopify product CSV of the signed-in owner's shop. A door:
// the session gives the shop (never the request); the service builds the
// file. Errors are translated JSON, like the other API routes.
export async function GET(): Promise<Response> {
  const requestHeaders = await headers();
  const t = apiTranslator(localeFromCookieHeader(requestHeaders.get("cookie")));
  const error = (status: number, key: Parameters<typeof t>[0]) => Response.json({ error: t(key) }, { status });

  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session) return error(401, "unauthorized");

  const shop = await getShopForOwner(session.user.id);
  if (!shop) return error(404, "shopNotFound");

  const { csv, exported, filename } = await exportShopifyCsv({ shopId: shop.id, now: new Date() });
  if (exported === 0) return error(404, "nothingToExport");

  return new Response(new TextEncoder().encode(csv), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      // The file name is ASCII (a slug and a date), so no filename* is needed.
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
