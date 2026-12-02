import { useTranslations } from "next-intl";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Link } from "@/i18n/navigation";
import { productDetailHref, type ProductListParams, type ProductRoutes } from "@/lib/product-list-params";
import type { ProductListRow } from "@/server/services/products";
import { DescriptionStatusBadge } from "./description-status-badge";
import { ProductStatusBadges } from "./new-draft-badge";
import { ProductThumbnail } from "./product-thumbnail";
import { useProductFormat } from "./use-product-format";

// Desktop list (md and up). The product name is the row's only link,
// stretched over the whole row, so the row is one tab stop.
// `params` is the list state the rows are shown with; product links carry it
// so the product page can link back to the same list.
export function ProductTable({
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
    <div className="rounded-xl border bg-card">
      <Table aria-label={t("listLabel")}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-14 pl-4">
              <span className="sr-only">{t("columns.image")}</span>
            </TableHead>
            <TableHead>{t("columns.name")}</TableHead>
            <TableHead>{t("columns.sku")}</TableHead>
            <TableHead className="text-right">{t("columns.price")}</TableHead>
            <TableHead>{t("columns.status")}</TableHead>
            <TableHead className="pr-4">{t("columns.updated")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id} className="relative">
              <TableCell className="pl-4">
                <ProductThumbnail src={row.imageUrl} />
              </TableCell>
              <TableCell className="max-w-80 whitespace-normal">
                <Link
                  href={productDetailHref(routes, row.id, params)}
                  className="font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                >
                  {row.name}
                </Link>
                {row.category && <div className="text-muted-foreground">{row.category}</div>}
              </TableCell>
              <TableCell className="font-mono text-xs">{row.sku ?? t("noValue")}</TableCell>
              <TableCell className="text-right tabular-nums">{format.price(row.price)}</TableCell>
              <TableCell>
                <ProductStatusBadges hasNewDraft={row.hasNewDraft}>
                  <DescriptionStatusBadge status={row.status} />
                </ProductStatusBadges>
              </TableCell>
              <TableCell className="pr-4 text-muted-foreground">{format.date(row.updatedAt)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
