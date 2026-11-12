import { CircleCheckIcon, CircleDashedIcon, PencilLineIcon, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { StatusBadge, type StatusTone } from "@/components/status-badge";
import type { ProductStatus } from "@/lib/product-list-params";

const STATUS_STYLE: Record<ProductStatus, { tone: StatusTone; icon: LucideIcon }> = {
  none: { tone: "neutral", icon: CircleDashedIcon },
  draft: { tone: "info", icon: PencilLineIcon },
  approved: { tone: "success", icon: CircleCheckIcon },
};

// The status of a product's description: icon + label + color.
export function DescriptionStatusBadge({ status }: { status: ProductStatus }) {
  const t = useTranslations("ProductStatus");
  const { tone, icon } = STATUS_STYLE[status];
  return (
    <StatusBadge tone={tone} icon={icon}>
      {t(status)}
    </StatusBadge>
  );
}
