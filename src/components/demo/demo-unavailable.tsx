import { StoreIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { EmptyState } from "@/components/states/empty-state";

// No demo shop in the database (npm run db:seed:demo never ran).
export function DemoUnavailable() {
  const t = useTranslations("Demo");
  return <EmptyState icon={StoreIcon} title={t("unavailableTitle")} description={t("unavailableText")} />;
}
