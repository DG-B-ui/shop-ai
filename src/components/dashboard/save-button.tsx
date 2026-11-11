"use client";

import { useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { Spinner } from "@/components/states/spinner";
import { Button } from "@/components/ui/button";

// Submit button for a server-action form: shows a spinner while the action
// runs and a success toast when it finishes. A failing action throws to the
// error boundary instead, which replaces the page.
export function SaveButton({ label, savedMessage }: { label: string; savedMessage: string }) {
  const { pending } = useFormStatus();
  const wasPending = useRef(false);

  useEffect(() => {
    if (wasPending.current && !pending) toast.success(savedMessage);
    wasPending.current = pending;
  }, [pending, savedMessage]);

  return (
    <Button type="submit" disabled={pending} className="self-start sm:self-auto">
      {pending && <Spinner />}
      {label}
    </Button>
  );
}
