import {
  CircleCheckIcon,
  InfoIcon,
  PackageIcon,
  TriangleAlertIcon,
  UploadIcon,
  CircleAlertIcon,
} from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, type ReactNode } from "react";
import { AppShell } from "@/components/app-shell/app-shell";
import { NextActionCard } from "@/components/dashboard/next-action-card";
import { DropZoneStatesDemo, PreviewCardsDemo } from "@/components/dev/import-demos";
import { BeforeAfter } from "@/components/landing/before-after";
import { LandingCtas } from "@/components/landing/landing-ctas";
import { LandingSteps } from "@/components/landing/landing-steps";
import { OnboardingSteps } from "@/components/onboarding/onboarding-steps";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import type { Locale } from "@/i18n/routing";
import { nextAction } from "@/lib/next-action";
import { ShopName } from "@/components/app-shell/shop-name";
import { UserMenu } from "@/components/app-shell/user-menu";
import {
  DialogDemo,
  DropdownDemo,
  ErrorStateDemo,
  ToastDemo,
} from "@/components/dev/styleguide-demos";
import { GenerationErrorsDemo, GenerationStatesDemo, PhotoInputDemos } from "@/components/dev/generation-demos";
import {
  EditStatesDemo,
  LongDescriptionEditorDemo,
  ReadOnlyDescriptionStatesDemo,
  ReviewStatesDemo,
} from "@/components/dev/review-demos";
import { DemoBanner } from "@/components/demo/demo-banner";
import { DemoNavLinks } from "@/components/demo/demo-nav";
import { DemoUnavailable } from "@/components/demo/demo-unavailable";
import { ExportSummary, SHOPIFY_EXPORT_HREF } from "@/components/export/export-summary";
import { IMPORT_STATUS_BADGE } from "@/components/import/import-status";
import { PREVIEW_COLUMN_CLASSES, PREVIEW_COLUMN_COUNT } from "@/components/import/preview-columns";
import {
  previewRowIssueClass,
  PreviewIssueRow,
  type PreviewIssueItem,
} from "@/components/import/preview-issue-row";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { PageHeader } from "@/components/page-header";
import { Pagination } from "@/components/pagination";
import { DescriptionStatusBadge } from "@/components/products/description-status-badge";
import { ProductCards } from "@/components/products/product-cards";
import { ProductListSkeleton } from "@/components/products/product-list-skeleton";
import { ProductInfo, type ProductInfoData } from "@/components/products/product-info";
import { ProductListTransition } from "@/components/products/product-list-transition";
import { ProductTable } from "@/components/products/product-table";
import { ProductToolbar } from "@/components/products/product-toolbar";
import { StatusTabs } from "@/components/products/status-tabs";
import { EmptyState } from "@/components/states/empty-state";
import { CardSkeleton, PageHeaderSkeleton, TableSkeleton } from "@/components/states/skeletons";
import { Spinner } from "@/components/states/spinner";
import { StatusBadge } from "@/components/status-badge";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { DASHBOARD_ROUTES, PRODUCT_STATUSES, type ProductListParams } from "@/lib/product-list-params";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PreviewStatus } from "@/server/services/csv-import";
import type { ProductListRow } from "@/server/services/products";

// Dev-only: every component, state and badge in one place, to check both
// themes and mobile widths. Not linked anywhere; 404 in production builds.
// Section titles and sample data are hardcoded English (dev tool, not
// product UI); the components themselves use their real message keys.

export const metadata: Metadata = {
  title: "Styleguide",
  robots: { index: false, follow: false },
};

// Literal class names so Tailwind generates them.
const SWATCHES: { name: string; className: string }[] = [
  { name: "background / foreground", className: "bg-background text-foreground" },
  { name: "card / card-foreground", className: "bg-card text-card-foreground" },
  { name: "sidebar / sidebar-foreground", className: "bg-sidebar text-sidebar-foreground" },
  { name: "muted / muted-foreground", className: "bg-muted text-muted-foreground" },
  { name: "secondary / secondary-foreground", className: "bg-secondary text-secondary-foreground" },
  { name: "primary / primary-foreground", className: "bg-primary text-primary-foreground" },
  { name: "primary-hover / primary-foreground", className: "bg-primary-hover text-primary-foreground" },
  { name: "success on success-muted (tint)", className: "bg-success-muted text-success" },
  { name: "info on info-muted (tint)", className: "bg-info-muted text-info" },
  { name: "warning on warning-muted (tint)", className: "bg-warning-muted text-warning" },
  { name: "destructive on destructive-muted (tint)", className: "bg-destructive-muted text-destructive" },
  { name: "destructive on card", className: "bg-card text-destructive" },
  { name: "destructive-solid / destructive-foreground", className: "bg-destructive-solid text-destructive-foreground" },
  { name: "destructive-solid-hover / destructive-foreground", className: "bg-destructive-solid-hover text-destructive-foreground" },
];

const LINE_SWATCHES: { name: string; className: string }[] = [
  { name: "border", className: "border-border" },
  { name: "input (3:1)", className: "border-input" },
  { name: "ring (focus)", className: "border-ring" },
];

type SampleRow = {
  row: number;
  status: PreviewStatus;
  handle: string | null;
  name: string;
  sku: string;
  price: string;
  error?: "nameRequired" | "invalidPrice";
  warning?: "rowNoMatchKey";
};

const SAMPLE_ROWS: SampleRow[] = [
  { row: 2, status: "new", handle: "cana-ceramica-albastra-350-ml", name: "Cană ceramică albastră 350 ml", sku: "CAN-350-BL", price: "49,90" },
  { row: 3, status: "update", handle: "ceai-verde-sencha", name: "Ceai verde Sencha 100 g", sku: "CEA-SEN-100", price: "32,00" },
  { row: 4, status: "error", handle: null, name: "", sku: "TRI-001", price: "—", error: "nameRequired" },
  { row: 5, status: "new", handle: "sosete-lana-merinos", name: "Șosete din lână merinos, mărimea 39–42", sku: "", price: "39,00", warning: "rowNoMatchKey" },
  { row: 6, status: "error", handle: "lumanare-parfumata", name: "Lumânare parfumată cu ceară de soia", sku: "LUM-SOI-01", price: "abc", error: "invalidPrice" },
];

const EXPORT_SUMMARIES = [
  {
    label: "some excluded, one with a newer draft",
    summary: { total: 204, exportable: 61, newerDraft: 3, withoutShopifyHandle: 2, unsafeTitle: 1, notApproved: 140 },
  },
  {
    label: "everything exportable",
    summary: { total: 12, exportable: 12, newerDraft: 0, withoutShopifyHandle: 0, unsafeTitle: 0, notApproved: 0 },
  },
  {
    label: "nothing to export",
    summary: { total: 30, exportable: 0, newerDraft: 0, withoutShopifyHandle: 0, unsafeTitle: 0, notApproved: 30 },
  },
];

const SAMPLE_LIST_PARAMS: ProductListParams = { status: "all", page: 2, sort: "updated" };

// One per kind, from the real helper.
const NEXT_ACTIONS = [
  nextAction({ shopTotal: 12, none: 5, draft: 4, approved: 3 }),
  nextAction({ shopTotal: 7, none: 0, draft: 1, approved: 6 }),
  nextAction({ shopTotal: 9, none: 0, draft: 0, approved: 9 }),
].filter((next) => next.kind !== "empty");

const SAMPLE_PRODUCTS: ProductListRow[] = [
  { id: "00000000-0000-4000-8000-000000000001", name: "Cană ceramică albastră 350 ml", category: "Căni", sku: "CAN-350-BL", price: "49.90", imageUrl: null, status: "approved", hasNewDraft: true, updatedAt: new Date("2026-11-10T09:30:00Z") },
  { id: "00000000-0000-4000-8000-000000000002", name: "Ceai verde Sencha 100 g", category: "Ceaiuri", sku: "CEA-SEN-100", price: "32.00", imageUrl: "/missing-image.jpg", status: "draft", hasNewDraft: false, updatedAt: new Date("2026-11-08T14:00:00Z") },
  { id: "00000000-0000-4000-8000-000000000003", name: "Șosete din lână merinos, mărimea 39–42, set de trei perechi în culori naturale", category: null, sku: null, price: null, imageUrl: null, status: "none", hasNewDraft: false, updatedAt: new Date("2026-10-30T08:15:00Z") },
];

const SAMPLE_PRODUCT_INFO: ProductInfoData[] = [
  {
    name: "Cană ceramică albastră 350 ml",
    sku: "CAN-350-BL",
    category: "Căni",
    brand: "Atelier Lut",
    price: "49.90",
    imageUrl: null,
    currentDescription:
      "<p>Cană din <strong>ceramică</strong>, glazurată manual.</p>\n<ul><li>350 ml</li><li>Merge la microunde</li></ul>",
  },
  {
    name: "Șosete din lână merinos",
    sku: null,
    category: null,
    brand: null,
    price: null,
    imageUrl: "/missing-image.jpg",
    currentDescription: null,
  },
];

export default function StyleguidePage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <AppShell
      shop={<ShopName name="Magazin Demo" />}
      account={<UserMenu name="Ana Popescu" email="ana.popescu@example.com" />}
    >
      <StyleguideContent />
    </AppShell>
  );
}

function StyleguideContent() {
  const t = useTranslations("CsvImport");
  const locale = useLocale() as Locale;

  return (
    <>
      <PageHeader
        title="Styleguide"
        description="Dev only. Check every component in light and dark, at 375, 768 and 1280px."
        actions={
          <>
            <LocaleSwitcher />
            <ThemeToggle />
          </>
        }
      />

      <Section title="Colors" description="Token pairs as used in components. All text pairs are AA in both themes.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SWATCHES.map((swatch) => (
            <div key={swatch.name} className={`flex items-center justify-between rounded-lg border p-4 ${swatch.className}`}>
              <span className="text-sm font-medium">{swatch.name}</span>
              <span className="text-lg font-semibold">Aa</span>
            </div>
          ))}
          {LINE_SWATCHES.map((swatch) => (
            <div key={swatch.name} className={`flex items-center justify-between rounded-lg border-2 bg-background p-4 ${swatch.className}`}>
              <span className="text-sm font-medium">{swatch.name}</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Typography" description="Geist with latin-ext; Geist Mono for SKUs and handles.">
        <div className="flex flex-col gap-3">
          <p className="text-2xl font-semibold tracking-tight">Page title · Descrieri de produs</p>
          <p className="text-lg font-semibold">Section title · Setările magazinului</p>
          <p>Body text. Generăm descrieri SEO pentru magazinul tău, în limba română.</p>
          <p className="text-sm text-muted-foreground">Muted hint text, 14px.</p>
          <p className="font-mono text-sm">CAN-350-BL · cana-ceramica-albastra-350-ml</p>
          <p>Diacritics: ă â î ș ț · Ă Â Î Ș Ț · „Șosete țesute în Brașov”</p>
        </div>
      </Section>

      <Section title="Primary vs destructive" description="Terracotta accent and rose-crimson destructive, side by side.">
        <div className="flex flex-wrap items-center gap-3">
          <Button>Primary</Button>
          <Button variant="destructive">Destructive (outline)</Button>
          <Button
            variant="destructive"
            className="border-destructive-solid bg-destructive-solid text-destructive-foreground"
          >
            Destructive (hover)
          </Button>
          <Button variant="destructive-solid">Destructive solid (confirm)</Button>
          <StatusBadge {...IMPORT_STATUS_BADGE.error}>{t("status.error")}</StatusBadge>
        </div>
        <Alert variant="destructive" role="alert" className="mt-4">
          <CircleAlertIcon aria-hidden="true" />
          <AlertDescription>{t("errors.unreadable")}</AlertDescription>
        </Alert>
      </Section>

      <Section title="Buttons" description="44px tall below md, compact from md up.">
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Default</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="link">Link</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm">Small</Button>
            <Button size="lg">Large</Button>
            <Button size="icon" aria-label="Upload">
              <UploadIcon aria-hidden="true" />
            </Button>
            <Button>
              <UploadIcon aria-hidden="true" />
              With icon
            </Button>
            <Button disabled>Disabled</Button>
            <Button disabled>
              <Spinner />
              {t("importing")}
            </Button>
          </div>
        </div>
      </Section>

      <Section title="Form controls" description="Labels on every field; hints and errors linked with aria-describedby.">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="sg-name">Product name</Label>
            <Input id="sg-name" defaultValue="Cană ceramică albastră" aria-describedby="sg-name-hint" />
            <p id="sg-name-hint" className="text-sm text-muted-foreground">
              Shown in the product list.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sg-price">Price</Label>
            <Input id="sg-price" defaultValue="abc" aria-invalid="true" aria-describedby="sg-price-error" />
            <p id="sg-price-error" className="flex items-center gap-1.5 text-sm text-destructive">
              <CircleAlertIcon aria-hidden="true" className="size-4" />
              {t("errors.invalidPrice", { value: "abc" })}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sg-file">{t("fileLabel")}</Label>
            <Input id="sg-file" type="file" accept=".csv,text/csv" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sg-disabled">Disabled</Label>
            <Input id="sg-disabled" disabled defaultValue="Read only" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sg-select">{t("field")}</Label>
            <NativeSelect id="sg-select" defaultValue="name">
              <NativeSelectOption value="">{t("ignore")}</NativeSelectOption>
              <NativeSelectOption value="name">{t("fields.name")}</NativeSelectOption>
              <NativeSelectOption value="sku">{t("fields.sku")}</NativeSelectOption>
              <NativeSelectOption value="price">{t("fields.price")}</NativeSelectOption>
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="sg-select-disabled">Disabled select</Label>
            <NativeSelect id="sg-select-disabled" disabled defaultValue="sku">
              <NativeSelectOption value="sku">{t("fields.sku")}</NativeSelectOption>
            </NativeSelect>
          </div>
        </div>
      </Section>

      <Section title="Badges" description="Status is icon + label + color.">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(IMPORT_STATUS_BADGE) as PreviewStatus[]).map((status) => (
            <StatusBadge key={status} {...IMPORT_STATUS_BADGE[status]}>
              {t(`status.${status}`)}
            </StatusBadge>
          ))}
          <StatusBadge tone="warning" icon={TriangleAlertIcon}>
            Warning
          </StatusBadge>
          <Badge>Default</Badge>
          <Badge variant="secondary">Secondary</Badge>
          <Badge variant="outline">Outline</Badge>
        </div>
      </Section>

      <Section title="Alerts" description="Inline banners, always with an icon.">
        <div className="flex flex-col gap-3">
          <Alert role="status">
            <InfoIcon aria-hidden="true" />
            <AlertTitle>Default</AlertTitle>
            <AlertDescription>{t("mappingHint")}</AlertDescription>
          </Alert>
          <Alert variant="info" role="status">
            <InfoIcon aria-hidden="true" />
            <AlertDescription>{t("intro")}</AlertDescription>
          </Alert>
          <Alert variant="success" role="status">
            <CircleCheckIcon aria-hidden="true" />
            <AlertTitle>{t("resultTitle")}</AlertTitle>
            <AlertDescription>{t("result", { inserted: 12, updated: 3, skipped: 1 })}</AlertDescription>
          </Alert>
          <Alert variant="warning" role="status">
            <TriangleAlertIcon aria-hidden="true" />
            <AlertDescription>{t("warnings.noMatchKey")}</AlertDescription>
          </Alert>
          <Alert variant="destructive" role="alert">
            <CircleAlertIcon aria-hidden="true" />
            <AlertDescription>{t("errors.tooLarge", { limit: 2 })}</AlertDescription>
          </Alert>
        </div>
      </Section>

      <Section title="Card">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle>Description language</CardTitle>
            <CardDescription>The language product descriptions are generated in.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm">Card content.</p>
          </CardContent>
          <CardFooter className="gap-2">
            <Button>Save</Button>
            <Button variant="ghost">Cancel</Button>
          </CardFooter>
        </Card>
      </Section>

      <Section
        title="Table"
        description="Row errors and warnings are a full-width strip under their row, in the same tint as the row (destructive if any error, else warning). On narrow screens the table scrolls inside its own box (focus it and use the arrow keys); the page never scrolls sideways."
      >
        <div className="rounded-md border">
          <Table scrollLabel={t("previewTitle")}>
            <TableHeader>
              <TableRow className="bg-muted/50 hover:bg-muted/50">
                <TableHead className={PREVIEW_COLUMN_CLASSES.row}>{t("rowColumn")}</TableHead>
                <TableHead className={PREVIEW_COLUMN_CLASSES.status}>{t("statusColumn")}</TableHead>
                <TableHead className={PREVIEW_COLUMN_CLASSES.handle}>{t("handleColumn")}</TableHead>
                <TableHead className={PREVIEW_COLUMN_CLASSES.name}>{t("nameColumn")}</TableHead>
                <TableHead className={PREVIEW_COLUMN_CLASSES.sku}>{t("skuColumn")}</TableHead>
                <TableHead className={PREVIEW_COLUMN_CLASSES.price}>{t("priceColumn")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {SAMPLE_ROWS.map((row) => {
                const issues: PreviewIssueItem[] = [
                  ...(row.error
                    ? [{ kind: "error" as const, key: row.error, text: t(`errors.${row.error}`, { value: row.price }) }]
                    : []),
                  ...(row.warning
                    ? [{ kind: "warning" as const, key: row.warning, text: t(`warnings.${row.warning}`) }]
                    : []),
                ];
                return (
                  <Fragment key={row.row}>
                    <TableRow className={cn("align-top", previewRowIssueClass(issues))}>
                      <TableCell className="tabular-nums text-muted-foreground">{row.row}</TableCell>
                      <TableCell>
                        <StatusBadge {...IMPORT_STATUS_BADGE[row.status]}>{t(`status.${row.status}`)}</StatusBadge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{row.handle ?? "—"}</TableCell>
                      <TableCell className="whitespace-normal">{row.name || "—"}</TableCell>
                      <TableCell className="font-mono text-xs">{row.sku || "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{row.price}</TableCell>
                    </TableRow>
                    {issues.length > 0 && (
                      <PreviewIssueRow
                        colSpan={PREVIEW_COLUMN_COUNT}
                        rowLabel={`${t("rowColumn")} ${row.row}`}
                        issues={issues}
                      />
                    )}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </Section>

      <Section
        title="CSV import"
        description="The upload zone: idle (drop a file or click to choose; on phones only “choose”), a file dragged over it, a chosen file, and a refused one (not a CSV or over 2 MB; the message is the page's error alert). The sample link sits in the zone, outside the click target. Below md the preview is a list of cards instead of the table above; a card with issues takes the row's tint."
      >
        <div className="flex flex-col gap-6">
          <DropZoneStatesDemo />
          <PreviewCardsDemo />
        </div>
      </Section>

      <Section
        title="Product list"
        description="Status tabs with counts, search + sort (typing here navigates to the real list), the md+ table and the mobile cards (both shown here; the real page shows one per breakpoint), pagination. Rows link to the product page; the second row's image fails to load and falls back to the icon."
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {PRODUCT_STATUSES.map((status) => (
              <DescriptionStatusBadge key={status} status={status} />
            ))}
          </div>
          <ProductListTransition>
            <StatusTabs
              params={SAMPLE_LIST_PARAMS}
              counts={{ all: 200, none: 66, draft: 67, approved: 67 }}
              routes={DASHBOARD_ROUTES}
            />
            <ProductToolbar params={SAMPLE_LIST_PARAMS} routes={DASHBOARD_ROUTES} />
          </ProductListTransition>
          <ProductTable rows={SAMPLE_PRODUCTS} params={SAMPLE_LIST_PARAMS} routes={DASHBOARD_ROUTES} />
          <div className="max-w-sm">
            <ProductCards rows={SAMPLE_PRODUCTS} params={SAMPLE_LIST_PARAMS} routes={DASHBOARD_ROUTES} />
          </div>
          <Pagination page={2} pageSize={25} total={200} hrefForPage={() => "/dev/styleguide"} />
        </div>
      </Section>

      <Section
        title="Product page"
        description="Product details (the CSV description in a native details element, as plain text; the second image fails and falls back to the icon), then every state of the description panel and its controls, and one banner per error code. Fixed sample states: nothing calls the API."
      >
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {SAMPLE_PRODUCT_INFO.map((product) => (
              <ProductInfo key={product.name} product={product} />
            ))}
          </div>
          <GenerationStatesDemo />
          <GenerationErrorsDemo />
        </div>
      </Section>

      <Section
        title="Photo input"
        description="The “Use photo” checkbox and thumbnail, only for a product with a usable photo (none for no image or a picsum placeholder). Live: Generate calls the stream route (mocked in e2e, “not found” by hand)."
      >
        <PhotoInputDemos />
      </Section>

      <Section
        title="Review"
        description="Approve / Unapprove / Edit on the version on screen, an older version read-only, the history list, then the edit form: no changes, unsaved changes, over the limit with an empty bullet, bullets at the maximum, and the leave dialog. The forms run the real reducer (Discard resets); nothing is saved."
      >
        <div className="flex flex-col gap-6">
          <ReviewStatesDemo />
          <EditStatesDemo />
        </div>
      </Section>

      <Section
        title="Shopify export"
        description="The export page from fixed summaries: some products excluded (no Shopify handle, a formula-like name, not approved) and a newer draft; all exportable; nothing to export (download disabled with the reason)."
      >
        <div className="flex flex-col gap-8">
          {EXPORT_SUMMARIES.map((demo) => (
            <div key={demo.label} className="flex flex-col gap-2">
              <p className="font-mono text-xs text-muted-foreground">{demo.label}</p>
              <ExportSummary summary={demo.summary} downloadHref={SHOPIFY_EXPORT_HREF} />
            </div>
          ))}
        </div>
      </Section>

      <Section
        title="Demo shop"
        description="The public read-only demo shop (/demo): the banner with the three steps and the invite link, its nav (Products current), the state without a seeded demo shop, and the read-only description card."
      >
        <div className="flex flex-col gap-6">
          <DemoBanner />
          <DemoNavLinks pathname="/demo/products" />
          <DemoUnavailable />
          <ReadOnlyDescriptionStatesDemo />
        </div>
      </Section>

      <Section
        title="Description editor"
        description="The long-description editor (Tiptap, loaded only when shown): h2, h3, bold, italic and flat bulleted lists only. Below it, the HTML it reports, before the server sanitizes and normalizes it."
      >
        <LongDescriptionEditorDemo />
      </Section>

      <Section title="Loading" description="Skeletons; screen readers hear “Loading…” once (LoadingState).">
        <div className="flex flex-col gap-6">
          <PageHeaderSkeleton />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <CardSkeleton />
            <CardSkeleton lines={2} />
          </div>
          <TableSkeleton rows={4} columns={5} />
          <ProductListSkeleton />
        </div>
      </Section>

      <Section title="Empty and error states">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <EmptyState
            icon={PackageIcon}
            headingLevel="h3"
            title="No products yet"
            description="Import a CSV file to add your products."
            action={
              <Button>
                <UploadIcon aria-hidden="true" />
                Import products
              </Button>
            }
          />
          <ErrorStateDemo />
        </div>
      </Section>

      <Section
        title="Onboarding and next action"
        description="A new account's empty shop (dashboard and product list): the three steps with the import and sample links. Once products exist, the dashboard's next step with real counts: products without a description, then drafts to approve, then the export."
      >
        <div className="flex flex-col gap-6">
          <OnboardingSteps />
          {NEXT_ACTIONS.map((next) => (
            <NextActionCard key={next.kind} next={next} />
          ))}
        </div>
      </Section>

      <Section
        title="Landing"
        description="The public home page's pieces: the CTAs, the three steps with their themed screenshots (mobile crops below lg) and the before/after from the demo fixtures."
      >
        <div className="flex flex-col gap-8">
          <LandingCtas />
          <LandingSteps locale={locale} />
          <BeforeAfter />
        </div>
      </Section>

      <Section
        title="Public header and footer"
        description="The header of the public pages: below md the language is one globe button with a menu (make the window narrower to see it), from md the RO/EN links. The footer stacks on phones."
      >
        <div className="flex flex-col gap-6 rounded-lg border">
          <SiteHeader />
          <SiteFooter />
        </div>
      </Section>

      <Section
        title="Overlays"
        description="Toasts, dialog, dropdown. The sheet is the mobile navigation: make the window narrower than 1024px and open the menu."
      >
        <div className="flex flex-col gap-4">
          <ToastDemo />
          <div className="flex flex-wrap items-center gap-3">
            <DialogDemo />
            <DropdownDemo />
          </div>
        </div>
      </Section>
    </>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const id = `sg-${title.toLowerCase().replace(/[^a-z]+/g, "-")}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 border-t pt-6">
      <div className="flex flex-col gap-1">
        <h2 id={id} className="text-lg font-semibold">
          {title}
        </h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  );
}
