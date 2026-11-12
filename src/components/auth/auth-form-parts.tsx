import { CircleAlertIcon } from "lucide-react";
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

export function AuthSubmit({ label, pending }: { label: string; pending: boolean }) {
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {pending && <Spinner />}
      {label}
    </Button>
  );
}
