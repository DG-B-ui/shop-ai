"use client";

import { SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useRouter } from "@/i18n/navigation";
import {
  MAX_QUERY_LENGTH,
  PRODUCT_SORTS,
  PRODUCTS_PATH,
  productListQuery,
  type ProductListParams,
  type ProductSort,
} from "@/lib/product-list-params";
import { useProductListTransition } from "./product-list-transition";

const SEARCH_DEBOUNCE_MS = 300;

// Search and sort. A plain GET form, so it also works without JavaScript;
// with it, typing searches after a pause (replacing the history entry, so
// Back doesn't step through every keystroke) and sorting navigates at once.
export function ProductToolbar({ params }: { params: ProductListParams }) {
  const t = useTranslations("Products");
  const router = useRouter();
  const { start } = useProductListTransition();

  const urlQuery = params.q ?? "";
  const [value, setValue] = useState(urlQuery);
  // The last search this component sent, to tell its own navigations apart
  // from outside ones (Clear filters, Back) that should reset the input.
  const [sent, setSent] = useState(urlQuery);
  const [seenUrlQuery, setSeenUrlQuery] = useState(urlQuery);
  if (urlQuery !== seenUrlQuery) {
    setSeenUrlQuery(urlQuery);
    if (urlQuery !== sent) {
      setValue(urlQuery);
      setSent(urlQuery);
    }
  }

  const search = (raw: string, history: "push" | "replace") => {
    const q = raw.trim() || undefined;
    if ((q ?? "") === sent) return;
    setSent(q ?? "");
    const href = { pathname: PRODUCTS_PATH, query: productListQuery(params, { q }) };
    start(() => (history === "push" ? router.push(href) : router.replace(href)));
  };

  useEffect(() => {
    const timer = setTimeout(() => search(value, "replace"), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // Only a change of the typed value starts a search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    search(value, "push");
  };

  const onSort = (sort: ProductSort) => {
    start(() =>
      router.push({ pathname: PRODUCTS_PATH, query: productListQuery(params, { sort }) }),
    );
  };

  return (
    <form
      role="search"
      method="get"
      onSubmit={onSubmit}
      className="flex flex-col gap-3 sm:flex-row sm:items-center"
    >
      {params.status !== "all" && <input type="hidden" name="status" value={params.status} />}
      <div className="relative flex-1 sm:max-w-sm">
        <label htmlFor="product-search" className="sr-only">
          {t("searchLabel")}
        </label>
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id="product-search"
          type="search"
          name="q"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={t("searchPlaceholder")}
          maxLength={MAX_QUERY_LENGTH}
          autoComplete="off"
          className="pl-9"
        />
      </div>
      <div className="flex items-center gap-2">
        <label htmlFor="product-sort" className="text-sm text-muted-foreground">
          {t("sortLabel")}
        </label>
        <NativeSelect
          id="product-sort"
          name="sort"
          value={params.sort}
          onChange={(event) => onSort(event.target.value as ProductSort)}
          wrapperClassName="flex-1 sm:flex-none"
        >
          {PRODUCT_SORTS.map((sort) => (
            <NativeSelectOption key={sort} value={sort}>
              {t(`sort.${sort}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {/* Without JavaScript, the sort change needs a submit button. */}
        <noscript>
          <Button type="submit" variant="outline">
            {t("searchSubmit")}
          </Button>
        </noscript>
      </div>
    </form>
  );
}
