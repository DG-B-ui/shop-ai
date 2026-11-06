import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";
import { SignUpForm } from "@/components/auth/sign-up-form";

export const metadata: Metadata = { title: "Creează cont" };

export default function SignUpPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-2xl font-semibold">Creează cont</h1>
      <SignUpForm />
      <p className="text-sm">
        Ai deja cont?{" "}
        <Link href="/sign-in" className="font-medium underline">
          Intră în cont
        </Link>
      </p>
    </main>
  );
}
