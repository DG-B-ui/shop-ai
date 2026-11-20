"use client";

import { useLayoutEffect, useRef, type ComponentProps, type KeyboardEvent } from "react";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

// A one-line value that may be long (the SEO title, a bullet): one row when
// short, growing with its content so nothing is cut off on narrow screens.
// Enter never inserts a line break (onEnter runs instead); a pasted break is
// turned into a space by the edit reducer. Grows with CSS field-sizing where
// supported, else by setting the height from the content.
export function SingleLineTextarea({
  onEnter,
  onKeyDown,
  className,
  value,
  ...props
}: Omit<ComponentProps<typeof Textarea>, "rows"> & { value: string; onEnter?: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || CSS.supports("field-sizing", "content")) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [value]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    onKeyDown?.(event);
    // Not while an input method is composing (Enter confirms the composition).
    if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      onEnter?.();
    }
  }

  return (
    <Textarea
      ref={ref}
      rows={1}
      value={value}
      onKeyDown={handleKeyDown}
      className={cn("min-h-11 resize-none overflow-hidden py-2 md:min-h-9 md:py-1.5", className)}
      {...props}
    />
  );
}
