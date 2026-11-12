"use client";

import { PackageIcon } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { cn } from "@/lib/utils";

// A square product image, or a package icon when there is none or it fails
// to load. Images are external (e.g. the Shopify CDN) and already sized
// there, so they skip the Next image optimizer (no remotePatterns needed).
// Decorative: the product name is always next to it.
export function ProductThumbnail({
  src,
  size = 40,
  className,
}: {
  src: string | null;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const box = cn(
    "flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground",
    className,
  );

  if (!src || failed) {
    return (
      <div className={box} style={{ width: size, height: size }}>
        <PackageIcon aria-hidden="true" className="size-1/2" />
      </div>
    );
  }
  return (
    <div className={box} style={{ width: size, height: size }}>
      <Image
        src={src}
        alt=""
        width={size}
        height={size}
        unoptimized
        loading="lazy"
        className="size-full object-cover"
        onError={() => setFailed(true)}
      />
    </div>
  );
}
