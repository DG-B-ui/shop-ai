"use client";

import type { DescriptionDto } from "@/lib/generation-events";
import type { QuotaView } from "@/lib/generation-ui";
import { GenerationView } from "./generation-view";
import { useDescriptionStream } from "./use-description-stream";

// The product page's description panel with live generation.
export function ProductGeneration({
  productId,
  saved,
  quota,
  hasApproved,
}: {
  productId: string;
  saved: DescriptionDto | null;
  quota: QuotaView;
  hasApproved: boolean;
}) {
  const { state, generate, cancel } = useDescriptionStream(productId);
  return (
    <GenerationView
      state={state}
      saved={saved}
      quota={quota}
      hasApproved={hasApproved}
      onGenerate={generate}
      onCancel={cancel}
    />
  );
}
