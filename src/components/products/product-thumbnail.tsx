"use client";

import { PackageIcon } from "lucide-react";
import Image from "next/image";
import { useCallback, useState } from "react";
import { cn } from "@/lib/utils";

type LoadState = "loading" | "loaded" | "failed";

// A square product image over a package icon. The icon shows until the image
// has actually loaded, so a slow, lazy (not yet in view) or broken image never
// leaves an empty box. Images are external (e.g. the Shopify CDN) and already
// sized there, so they skip the Next image optimizer (no remotePatterns
// needed). Decorative by default: the product name is always next to it.
export function ProductThumbnail({
  src,
  size = 40,
  className,
  alt = "",
}: {
  src: string | null;
  size?: number;
  className?: string;
  /** Only where the image itself carries meaning (e.g. the photo sent to Claude). */
  alt?: string;
}) {
  const [state, setState] = useState<LoadState>("loading");

  // The server-rendered <img> can finish (or fail) before React attaches
  // onLoad/onError, so read its result once it mounts.
  const checkSettled = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete) setState(img.naturalWidth > 0 ? "loaded" : "failed");
  }, []);

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted text-muted-foreground",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {state !== "loaded" && <PackageIcon aria-hidden="true" className="size-1/2" />}
      {src && state !== "failed" && (
        <Image
          ref={checkSettled}
          src={src}
          alt={alt}
          width={size}
          height={size}
          unoptimized
          loading="lazy"
          className={cn("absolute inset-0 size-full object-cover", state !== "loaded" && "opacity-0")}
          onLoad={() => setState("loaded")}
          onError={() => setState("failed")}
        />
      )}
    </div>
  );
}
