import { useId, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ComponentProps (not InputHTMLAttributes) so it takes a ref (React 19).
type AuthFieldProps = ComponentProps<"input"> & {
  label: string;
  name: string;
};

export function AuthField({ label, name, ...inputProps }: AuthFieldProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={name} required {...inputProps} />
    </div>
  );
}
