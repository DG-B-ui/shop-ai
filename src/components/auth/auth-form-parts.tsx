"use client";

import { CircleAlertIcon } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Spinner } from "@/components/states/spinner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

// Shared pieces of the sign-in and sign-up forms.

export function AuthError({ message }: { message: string }) {
  return (
    <Alert variant="destructive" role="alert">
      <CircleAlertIcon aria-hidden="true" />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

const noSubscribe = () => () => {};

// Disabled until the form has hydrated. Before that the form is plain HTML,
// and a native submit would bypass the client (the forms are also
// method="post", so the fields never land in the URL); a disabled default
// button also blocks submitting with Enter.
// Sign-out is a full page load, so the sign-in page is often fresh.
export function AuthSubmit({ label, pending }: { label: string; pending: boolean }) {
  const hydrated = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  return (
    <Button type="submit" disabled={pending || !hydrated} className="w-full">
      {pending && <Spinner />}
      {label}
    </Button>
  );
}
