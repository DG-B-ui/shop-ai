"use client";

import { createContext, use, useTransition, type ReactNode, type TransitionStartFunction } from "react";
import { cn } from "@/lib/utils";

// Shares one transition between the toolbar (search, sort) and the results,
// so the results dim while a search navigation is pending.

const TransitionContext = createContext<{ pending: boolean; start: TransitionStartFunction } | null>(
  null,
);

export function ProductListTransition({ children }: { children: ReactNode }) {
  const [pending, start] = useTransition();
  return <TransitionContext value={{ pending, start }}>{children}</TransitionContext>;
}

export function useProductListTransition() {
  const context = use(TransitionContext);
  if (!context) throw new Error("useProductListTransition needs a <ProductListTransition>");
  return context;
}

export function ProductListResults({ children }: { children: ReactNode }) {
  const { pending } = useProductListTransition();
  return (
    <div
      aria-busy={pending}
      className={cn("flex flex-col gap-4 transition-opacity", pending && "opacity-60")}
    >
      {children}
    </div>
  );
}
