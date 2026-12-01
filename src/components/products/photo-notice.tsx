"use client";

import { ImageOffIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { PhotoNoticeCode } from "@/lib/generation-events";

// Why the product photo wasn't used (task 5). Not an error: the generation
// went on from the product data, so this is a status, kept after the run ends
// until the next one starts.
export function PhotoNotice({ code }: { code: PhotoNoticeCode | null }) {
  const t = useTranslations("ProductPage");
  if (code === null) return null;
  return (
    <Alert variant="info" role="status">
      <ImageOffIcon aria-hidden="true" />
      <AlertDescription>{t(`photoNotices.${code}`)}</AlertDescription>
    </Alert>
  );
}
