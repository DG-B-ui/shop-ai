import { Link } from "@/i18n/navigation";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">shop-ai</h1>
      <p className="text-lg leading-8">
        Descrieri de produs în limba română, optimizate SEO, pentru magazinul
        tău online. Încarci exportul de produse, verifici textele generate și
        le imporți înapoi în magazin.
      </p>
      <div className="flex gap-4">
        <Link
          href="/sign-up"
          className="rounded-md bg-foreground px-4 py-2 font-medium text-background"
        >
          Creează cont
        </Link>
        <Link
          href="/sign-in"
          className="rounded-md border border-black/15 px-4 py-2 font-medium dark:border-white/20"
        >
          Intră în cont
        </Link>
      </div>
    </main>
  );
}
