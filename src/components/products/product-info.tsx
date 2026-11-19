import { ChevronRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { htmlToPlainText } from "@/lib/description-text";
import { cn, focusRing } from "@/lib/utils";
import type { ProductDetail } from "@/server/services/products";
import { ProductThumbnail } from "./product-thumbnail";
import { useProductFormat } from "./use-product-format";

export type ProductInfoData = Pick<
  ProductDetail,
  "name" | "sku" | "category" | "brand" | "price" | "imageUrl" | "currentDescription"
>;

// The product's own data on its page: image, meta, and the description it
// was imported with (shown as text, never as HTML).
export function ProductInfo({ product }: { product: ProductInfoData }) {
  const t = useTranslations("ProductPage");
  const tProducts = useTranslations("Products");
  const format = useProductFormat();
  const csvText = product.currentDescription ? htmlToPlainText(product.currentDescription) : "";

  const rows: { label: string; value: ReactNode; mono?: boolean }[] = [
    { label: t("sku"), value: product.sku ?? tProducts("noValue"), mono: product.sku !== null },
    { label: t("category"), value: product.category ?? tProducts("noValue") },
    { label: t("brand"), value: product.brand ?? tProducts("noValue") },
    { label: t("price"), value: format.price(product.price) },
  ];

  return (
    <section
      aria-labelledby="product-info-title"
      className="flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-4 sm:p-6"
    >
      <h2 id="product-info-title" className="text-lg font-semibold">
        {t("infoTitle")}
      </h2>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start xl:flex-col">
        <ProductThumbnail src={product.imageUrl} size={160} className="rounded-lg" />
        <dl className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-4 gap-y-2.5 text-sm">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className={cn("min-w-0 break-words", row.mono && "font-mono text-xs")}>{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {csvText ? (
        <details className="group rounded-lg border">
          <summary
            className={cn(
              "flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 text-sm font-medium md:min-h-9 [&::-webkit-details-marker]:hidden",
              focusRing,
            )}
          >
            <ChevronRightIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
            />
            {t("csvDescription")}
          </summary>
          <p className="px-3 pb-3 text-sm leading-relaxed break-words whitespace-pre-line text-muted-foreground">
            {csvText}
          </p>
        </details>
      ) : (
        <p className="text-sm text-muted-foreground">{t("csvDescriptionEmpty")}</p>
      )}
    </section>
  );
}
