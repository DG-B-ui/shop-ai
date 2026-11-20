"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

// The long-description editor, fetched only when it first renders (when the
// owner starts editing), never server-rendered: Tiptap and ProseMirror stay out
// of the product page's initial JavaScript.
export const LazyLongDescriptionEditor = dynamic(
  () => import("./long-description-editor").then((module) => module.LongDescriptionEditor),
  {
    ssr: false,
    loading: () => <Skeleton aria-hidden="true" className="h-60 w-full rounded-md" />,
  },
);
