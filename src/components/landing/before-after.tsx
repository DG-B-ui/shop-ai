import { ArrowRightIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { DESCRIPTION_HTML_CLASSES } from "@/components/products/description-html-classes";
import { TEXT_LINK_CLASSES } from "@/components/text-link";
import { Link } from "@/i18n/navigation";
import { DEMO_ROUTES } from "@/lib/product-list-params";
import { cn } from "@/lib/utils";
import { landingExample } from "./landing-example";

// A real demo-shop product: the imported description next to the approved,
// generated one (the same fields as the product page).
export function BeforeAfter() {
  const t = useTranslations("Landing");
  const tFields = useTranslations("ProductPage.fields");
  const example = landingExample();
  const { after } = example;

  return (
    <section id="example" aria-labelledby="example-title" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 id="example-title" className="text-2xl font-semibold tracking-tight sm:text-3xl">
          {t("exampleTitle")}
        </h2>
        <p className="max-w-2xl leading-7 text-muted-foreground">{t("exampleIntro")}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-5">
        <article lang="ro" className="flex flex-col gap-3 self-start rounded-xl border bg-muted p-5 md:col-span-2">
          <h3 className="text-sm font-medium text-muted-foreground">{t("beforeLabel")}</h3>
          <p className="font-medium">{example.productName}</p>
          <p className="text-sm leading-relaxed">{example.before}</p>
        </article>

        <article lang="ro" className="flex flex-col gap-4 rounded-xl border bg-card p-5 md:col-span-3">
          <h3 className="text-sm font-medium text-muted-foreground">{t("afterLabel", { model: after.modelName })}</h3>
          <Field label={tFields("title")}>
            <p className="font-medium">{after.title}</p>
          </Field>
          <Field label={tFields("shortDescription")}>
            <p className="text-sm leading-relaxed">{after.shortDescription}</p>
          </Field>
          <Field label={tFields("longDescription")}>
            <div
              className={DESCRIPTION_HTML_CLASSES}
              // Committed demo fixtures, sanitized in landingExample().
              dangerouslySetInnerHTML={{ __html: after.longDescriptionHtml }}
            />
          </Field>
          <Field label={tFields("bullets")}>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
              {after.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          </Field>
          <Field label={tFields("metaDescription")}>
            <p className="text-sm leading-relaxed">{after.metaDescription}</p>
          </Field>
        </article>
      </div>

      <p>
        <Link
          href={`${DEMO_ROUTES.products}/${example.productId}?v=${after.version}`}
          className={cn(TEXT_LINK_CLASSES, "inline-flex items-center gap-1")}
        >
          {t("exampleLink")}
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </Link>
      </p>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5 border-t pt-3">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      {children}
    </div>
  );
}
