"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useReducer, useRef } from "react";
import { toast } from "sonner";
import { useRouter } from "@/i18n/navigation";
import { runGeneration } from "@/lib/generation-client";
import {
  generationReducer,
  INITIAL_GENERATION_STATE,
  type GenerationAction,
} from "@/lib/generation-state";

// Runs streamed generations for one product. The flow itself lives in
// generationReducer and runGeneration (both unit-tested); this wires them to
// React, the toast and the router.
export function useDescriptionStream(productId: string) {
  const [state, dispatch] = useReducer(generationReducer, INITIAL_GENERATION_STATE);
  const controllerRef = useRef<AbortController | null>(null);
  const router = useRouter();
  const t = useTranslations("ProductPage");

  // usePhoto: also send the product photo (the "Use photo" checkbox, task 5).
  const generate = useCallback((usePhoto = false) => {
    if (controllerRef.current) return; // a run is in progress
    const controller = new AbortController();
    controllerRef.current = controller;
    dispatch({ type: "start" });

    const onAction = (action: GenerationAction) => {
      dispatch(action);
      if (action.type === "event" && action.event.type === "done") {
        const { version } = action.event.description;
        toast.success(t("toastDone"), { description: t("toastDoneText", { version }) });
        // Brings the new draft, the product status and the quota from the
        // server; the product list is dynamic, so it is fresh on the next visit.
        router.refresh();
      }
    };

    void runGeneration({ productId, signal: controller.signal, usePhoto, dispatch: onAction }).finally(() => {
      if (controllerRef.current === controller) controllerRef.current = null;
    });
  }, [productId, router, t]);

  const cancel = useCallback(() => controllerRef.current?.abort(), []);

  // Leaving the page (unmount, or hidden by Activity under Cache Components)
  // cancels a run in progress; the attempt still counts toward the limits.
  useEffect(() => {
    const ref = controllerRef;
    return () => ref.current?.abort();
  }, []);

  return { state, generate, cancel };
}
