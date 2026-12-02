import { ArrowLeftIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import type { productListHref } from "@/lib/product-list-params";

// The product page's way back to the list it was opened from (the product
// links carry the list's search, filter, page and sort: productDetailHref).
export function BackLink({ href }: { href: ReturnType<typeof productListHref> }) {
  const t = useTranslations("Products");
  return (
    <Button asChild variant="ghost" size="sm" className="-ml-2">
      <Link href={href}>
        <ArrowLeftIcon aria-hidden="true" />
        {t("backToList")}
      </Link>
    </Button>
  );
}
