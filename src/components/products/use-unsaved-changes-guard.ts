"use client";

// next/navigation's router, not the i18n one: the intercepted link's URL
// already contains the locale prefix.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { setLeaveGuard } from "@/lib/leave-guard";
import { shouldGuardNavigation } from "@/lib/navigation-guard";

type Pending = { href: string } | { resolve: (leave: boolean) => void } | { discard: true };

// While `dirty`, asks before unsaved edits are lost:
// - reload, closing the tab, external links: the browser's own beforeunload prompt;
// - in-app links (sidebar, history, back link): the click is intercepted in
//   the capture phase, before Next's Link handles it, and the dialog opens;
// - signing out: through the leave guard (src/lib/leave-guard.ts).
// Confirming calls onDiscard first (the edits are dropped, so a page kept
// alive by <Activity> never shows them again), then continues. The browser's
// back and forward buttons can't be intercepted; <Activity> keeps the edits
// on the hidden page in that case.
export function useUnsavedChangesGuard({ dirty, onDiscard }: { dirty: boolean; onDiscard: () => void }) {
  const router = useRouter();
  const [pending, setPending] = useState<Pending | null>(null);
  const onDiscardRef = useRef(onDiscard);
  useEffect(() => {
    onDiscardRef.current = onDiscard;
  });

  useEffect(() => {
    if (!dirty) return;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers only show the prompt when returnValue is set.
      event.returnValue = "";
    };
    const onClick = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const link = { href: anchor.href, target: anchor.target, download: anchor.hasAttribute("download") };
      if (!shouldGuardNavigation(event, link, window.location.href)) return;
      event.preventDefault();
      event.stopPropagation();
      setPending({ href: anchor.href });
    };
    const unregister = setLeaveGuard(() => new Promise<boolean>((resolve) => setPending({ resolve })));

    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
      unregister();
    };
  }, [dirty]);

  function confirm() {
    const current = pending;
    setPending(null);
    onDiscardRef.current();
    if (!current) return;
    if ("href" in current) {
      const url = new URL(current.href);
      router.push(`${url.pathname}${url.search}${url.hash}`);
    } else if ("resolve" in current) {
      current.resolve(true);
    }
  }

  function cancel() {
    if (pending && "resolve" in pending) pending.resolve(false);
    setPending(null);
  }

  return {
    dialogOpen: pending !== null,
    confirm,
    cancel,
    /** Opens the dialog for the editor's own Discard button. */
    askToDiscard: () => setPending({ discard: true }),
  };
}
