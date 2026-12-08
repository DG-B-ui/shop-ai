import { SparklesIcon } from "lucide-react";
import type { Metadata } from "next";
import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import { notFound } from "next/navigation";
import { screenshotImage } from "@/components/landing/themed-screenshot";
import type { Locale } from "@/i18n/routing";

// Dev-only: the layout of the Open Graph image (1200×630), with the real
// tokens and Geist. scripts/landing-images.ts screenshots it in the light
// theme into public/og/og-<locale>.png. Not linked anywhere; 404 in production.

export const metadata: Metadata = {
  title: "OG image",
  robots: { index: false, follow: false },
};

export default function OgImagePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <OgImage />;
}

function OgImage() {
  const t = useTranslations("Landing");
  const locale = useLocale() as Locale;
  return (
    <div
      data-og-image
      className="relative flex h-[630px] w-[1200px] shrink-0 overflow-hidden border-b-8 border-primary bg-background text-foreground"
    >
      <div className="relative z-10 flex w-[560px] shrink-0 flex-col justify-between py-14 pr-6 pl-16">
        <div className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
          <span className="flex size-11 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <SparklesIcon aria-hidden="true" className="size-6" />
          </span>
          shop-ai
        </div>
        <div className="flex flex-col gap-5">
          <p className="text-xl font-medium text-primary">{t("eyebrow")}</p>
          <p className="text-[44px] leading-[1.12] font-semibold tracking-tight">{t("title")}</p>
        </div>
        <p className="text-lg text-muted-foreground">{t("value")}</p>
      </div>
      <div className="absolute top-14 left-[610px] w-[560px] overflow-hidden rounded-xl shadow-xl">
        <Image
          {...screenshotImage("product", locale, "light", "desktop")}
          alt=""
          priority
          unoptimized
          className="h-auto w-full"
        />
      </div>
    </div>
  );
}
