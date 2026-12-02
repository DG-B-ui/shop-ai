import { useTranslations } from "next-intl";
import { ListCard, ListCardList } from "@/components/list-card";
import { productDetailHref, type ProductListParams, type ProductRoutes } from "@/lib/product-list-params";
import type { ProductListRow } from "@/server/services/products";
import { DescriptionStatusBadge } from "./description-status-badge";
import { ProductStatusBadges } from "./new-draft-badge";
import { ProductThumbnail } from "./product-thumbnail";
import { useProductFormat } from "./use-product-format";

// Mobile list (below md): the same rows as ProductTable, as cards.
export function ProductCards({
  rows,
  params,
  routes,
}: {
  rows: ProductListRow[];
  params: ProductListParams;
  routes: ProductRoutes;
}) {
  const t = useTranslations("Products");
  const format = useProductFormat();
  return (
    <ListCardList label={t("listLabel")}>
      {rows.map((row) => (
        <ListCard
          key={row.id}
          href={productDetailHref(routes, row.id, params)}
          title={row.name}
          subtitle={row.category ?? undefined}
          media={<ProductThumbnail src={row.imageUrl} size={48} />}
          badge={
            <ProductStatusBadges hasNewDraft={row.hasNewDraft} stacked>
              <DescriptionStatusBadge status={row.status} />
            </ProductStatusBadges>
          }
          meta={
            <>
              {row.sku && <span className="font-mono text-xs leading-5">{t("skuValue", { sku: row.sku })}</span>}
              <span className="font-medium text-foreground tabular-nums">{format.price(row.price)}</span>
              <span>{t("updatedOn", { date: format.date(row.updatedAt) })}</span>
            </>
          }
        />
      ))}
    </ListCardList>
  );
}
