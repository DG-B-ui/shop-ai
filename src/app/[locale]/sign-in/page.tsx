import type { Metadata } from "next";
import { Link } from "@/i18n/navigation";
import { SignInForm } from "@/components/auth/sign-in-form";

export const metadata: Metadata = { title: "Intră în cont" };

export default function SignInPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-2xl font-semibold">Intră în cont</h1>
      <SignInForm />
      <p className="text-sm">
        Nu ai cont?{" "}
        <Link href="/sign-up" className="font-medium underline">
          Creează cont
        </Link>
      </p>
    </main>
  );
}
