import { CircleAlertIcon, CirclePlusIcon, RefreshCwIcon, type LucideIcon } from "lucide-react";
import type { StatusTone } from "@/components/status-badge";
import type { PreviewStatus } from "@/server/services/csv-import";

// How each import preview status looks; the label comes from
// CsvImport.status.<status>.
export const IMPORT_STATUS_BADGE: Record<PreviewStatus, { tone: StatusTone; icon: LucideIcon }> = {
  new: { tone: "success", icon: CirclePlusIcon },
  update: { tone: "info", icon: RefreshCwIcon },
  error: { tone: "destructive", icon: CircleAlertIcon },
};
