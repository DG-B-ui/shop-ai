import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";

// /demo is the link shared on the home and sign-up pages; the demo starts at
// the product list.
export default async function DemoPage() {
  return redirect({ href: "/demo/products", locale: await getLocale() });
}
