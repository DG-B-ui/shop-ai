"use client";

import { useEffect, useRef, type ReactNode } from "react";

const EDGE_MARGIN_PX = 8;

// A horizontally scrolling container that brings its [aria-current="page"]
// child into view (nearest edge) on mount and whenever `activeKey` changes.
// It scrolls only this container, never the page, and jumps instead of
// animating when the user prefers reduced motion.
export function ScrollActiveIntoView({
  activeKey,
  className,
  children,
}: {
  activeKey: string;
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    const active = container?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!container || !active) return;

    // Keep a little room so the item doesn't sit flush against the edge.
    const box = container.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    const left = box.left + EDGE_MARGIN_PX;
    const right = box.right - EDGE_MARGIN_PX;
    const delta = item.left < left ? item.left - left : item.right > right ? item.right - right : 0;
    if (delta === 0) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    container.scrollBy({ left: delta, behavior: reduceMotion ? "auto" : "smooth" });
  }, [activeKey]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
