import { headers } from "next/headers";
import { apiTranslator, localeFromCookieHeader } from "@/i18n/api-locale";
import { csvAttachment } from "@/lib/csv-attachment";
import { exportShopifyCsv } from "@/server/services/shopify-export";
import { getDemoShop } from "@/server/services/shops";

// Downloads the Shopify product CSV of the public read-only demo shop (task
// 7.5). No session: the shop is always the demo shop, never one from the
// request. Exporting only reads.
export async function GET(): Promise<Response> {
  const requestHeaders = await headers();
  const t = apiTranslator(localeFromCookieHeader(requestHeaders.get("cookie")));
  const error = (status: number, key: Parameters<typeof t>[0]) => Response.json({ error: t(key) }, { status });

  const shop = await getDemoShop();
  if (!shop) return error(404, "demoUnavailable");

  const { csv, exported, filename } = await exportShopifyCsv({ shopId: shop.id, now: new Date() });
  if (exported === 0) return error(404, "demoUnavailable");

  return csvAttachment(csv, filename);
}
