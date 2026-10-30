import type { InputHTMLAttributes } from "react";

type AuthFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  name: string;
};

export function AuthField({ label, name, ...inputProps }: AuthFieldProps) {
  return (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      <input
        name={name}
        required
        className="rounded-md border border-black/15 bg-transparent px-3 py-2 text-base font-normal dark:border-white/20"
        {...inputProps}
      />
    </label>
  );
}

export const submitButtonClass =
  "rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-60";
