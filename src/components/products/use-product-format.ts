import { useFormatter, useTranslations } from "next-intl";

// The shop has no currency setting yet; Romanian shops sell in lei.
const CURRENCY = "RON";

// Price and date formatting for product rows, per UI locale.
export function useProductFormat() {
  const format = useFormatter();
  const t = useTranslations("Products");
  return {
    price: (price: string | null) =>
      price === null ? t("noValue") : format.number(Number(price), { style: "currency", currency: CURRENCY }),
    date: (date: Date) => format.dateTime(date, { dateStyle: "medium" }),
  };
}
