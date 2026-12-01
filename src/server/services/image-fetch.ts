import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

// Fetches a product image from a URL that came from an imported CSV, so the
// URL is untrusted: it could point the server at itself, the local network or
// a cloud metadata endpoint (SSRF). Guards (task 5, docs/phase-1.md):
// - http(s) only, no credentials in the URL, ports 80 and 443 only;
// - every address the host resolves to must be public, and the connection
//   goes to that same checked address (no second DNS lookup to rebind);
// - redirects are followed by hand, at most 3, each hop checked the same way;
// - one deadline for the whole fetch, size limit enforced while streaming;
// - the Content-Type must be one of the formats Claude reads and the magic
//   bytes must agree with it.
// Built on node:http/https only: no new dependency.

export const IMAGE_MEDIA_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
export type ImageMediaType = (typeof IMAGE_MEDIA_TYPES)[number];

export type ImageFetchErrorCode =
  | "invalid_url"
  | "blocked_address"
  | "too_many_redirects"
  | "http_error"
  | "network"
  | "timeout"
  | "too_large"
  | "unsupported_type"
  | "cancelled";

export class ImageFetchError extends Error {
  name = "ImageFetchError";

  constructor(
    readonly code: ImageFetchErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

export interface ResolvedAddress {
  address: string;
  family: 4 | 6;
}

export interface FetchImageOptions {
  signal?: AbortSignal;
  /** For the whole fetch, redirects included. */
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  /** Resolves a host name to all its addresses (default: the system resolver). */
  lookup?: (hostname: string) => Promise<ResolvedAddress[]>;
  /** Tests only: the address and port rules. */
  isAllowedAddress?: (ip: string) => boolean;
  isAllowedPort?: (port: number) => boolean;
}

export interface FetchedImage {
  bytes: Buffer;
  contentType: ImageMediaType;
  /** The URL after redirects. */
  finalUrl: string;
}

export const DEFAULT_TIMEOUT_MS = 5_000;
// Claude accepts up to 10 MB per image (Vision › Request limits); we resize
// before sending, so this only bounds what we download.
export const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
export const DEFAULT_MAX_REDIRECTS = 3;

// Only the formats Claude reads, so a CDN doesn't negotiate AVIF or JPEG XL.
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
const USER_AGENT = "shop-ai-image-fetch/1.0";
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

// Addresses that are not on the public internet.
const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local, incl. cloud metadata 169.254.169.254
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // documentation
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, incl. broadcast
] as const) {
  blocked.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of [
  ["::", 96], // unspecified, loopback, IPv4-compatible
  ["64:ff9b::", 96], // NAT64: can reach any IPv4 address
  ["2001::", 32], // Teredo: embeds an IPv4 address
  ["2001:db8::", 32], // documentation
  ["2002::", 16], // 6to4: embeds an IPv4 address
  ["fc00::", 7], // unique local
  ["fe80::", 10], // link-local
  ["ff00::", 8], // multicast
] as const) {
  blocked.addSubnet(network, prefix, "ipv6");
}

// The 8 groups of an IPv6 address (also with an embedded dotted IPv4 tail).
function ipv6Groups(ip: string): number[] {
  let text = ip;
  const dotted = text.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted) {
    const [a, b, c, d] = dotted[1].split(".").map(Number);
    text = `${text.slice(0, -dotted[1].length)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head, tail] = text.split("::");
  const parse = (part: string | undefined) => (part ? part.split(":").map((group) => parseInt(group, 16)) : []);
  const left = parse(head);
  const right = parse(tail);
  const zeros = tail === undefined ? [] : new Array<number>(8 - left.length - right.length).fill(0);
  return [...left, ...zeros, ...right];
}

// An IPv4-mapped IPv6 address (::ffff:a.b.c.d) as plain IPv4, else null.
function mappedIpv4(ip: string): string | null {
  const groups = ipv6Groups(ip);
  if (groups.length !== 8 || groups.slice(0, 5).some((group) => group !== 0) || groups[5] !== 0xffff) return null;
  return [groups[6] >> 8, groups[6] & 0xff, groups[7] >> 8, groups[7] & 0xff].join(".");
}

// True only for an IP address on the public internet.
export function isPublicAddress(ip: string): boolean {
  const version = isIP(ip);
  if (version === 4) return !blocked.check(ip, "ipv4");
  if (version === 6) {
    const v4 = mappedIpv4(ip);
    return v4 !== null ? !blocked.check(v4, "ipv4") : !blocked.check(ip, "ipv6");
  }
  return false;
}

// The format the bytes really are, from their magic numbers.
export function sniffImageType(bytes: Buffer): ImageMediaType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString("latin1"))) return "image/gif";
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

async function systemLookup(hostname: string): Promise<ResolvedAddress[]> {
  const addresses = await dnsLookup(hostname, { all: true, verbatim: true });
  return addresses.map(({ address, family }) => ({ address, family: family === 6 ? 6 : 4 }));
}

const defaultPort = (url: URL) => (url.protocol === "https:" ? 443 : 80);

function checkedUrl(raw: string | URL, isAllowedPort: (port: number) => boolean): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch (error) {
    throw new ImageFetchError("invalid_url", "The image URL is not a valid URL", { cause: error });
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ImageFetchError("invalid_url", `Unsupported URL scheme ${url.protocol}`);
  }
  if (url.username || url.password) throw new ImageFetchError("invalid_url", "Credentials in the image URL");
  const port = url.port ? Number(url.port) : defaultPort(url);
  if (!isAllowedPort(port)) throw new ImageFetchError("invalid_url", `Port ${port} is not allowed`);
  return url;
}

interface Hop {
  status: number;
  location: string | null;
  body?: { bytes: Buffer; contentType: ImageMediaType };
}

// Fetches a public image; every failure is an ImageFetchError with a code.
export async function fetchPublicImage(rawUrl: string, options: FetchImageOptions = {}): Promise<FetchedImage> {
  const {
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxBytes = DEFAULT_MAX_BYTES,
    maxRedirects = DEFAULT_MAX_REDIRECTS,
    lookup = systemLookup,
    isAllowedAddress = isPublicAddress,
    isAllowedPort = (port: number) => port === 80 || port === 443,
  } = options;

  if (signal?.aborted) throw new ImageFetchError("cancelled", "The image fetch was cancelled");

  // One controller for the whole fetch: the deadline and the caller's signal
  // both abort it, with the reason as an ImageFetchError.
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new ImageFetchError("timeout", `The image fetch took longer than ${timeoutMs} ms`)),
    timeoutMs,
  );
  const onAbort = () => controller.abort(new ImageFetchError("cancelled", "The image fetch was cancelled"));
  signal?.addEventListener("abort", onAbort, { once: true });
  const stopped = () => controller.signal.reason as ImageFetchError;

  try {
    let url = checkedUrl(rawUrl, isAllowedPort);
    for (let redirects = 0; ; redirects++) {
      const target = await resolveTarget(url);
      if (controller.signal.aborted) throw stopped();
      const hop = await request(url, target);
      if (hop.body) return { ...hop.body, finalUrl: url.href };
      if (!hop.location) throw new ImageFetchError("http_error", `HTTP ${hop.status} without a Location header`);
      if (redirects === maxRedirects) {
        throw new ImageFetchError("too_many_redirects", `More than ${maxRedirects} redirects`);
      }
      let next: URL;
      try {
        next = new URL(hop.location, url);
      } catch (error) {
        throw new ImageFetchError("invalid_url", "The redirect Location is not a valid URL", { cause: error });
      }
      url = checkedUrl(next, isAllowedPort);
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }

  // The address to connect to: a literal IP is checked as it is; a host name
  // must resolve only to allowed addresses.
  async function resolveTarget(url: URL): Promise<ResolvedAddress> {
    const host = url.hostname.replace(/^\[(.*)\]$/, "$1");
    const literal = isIP(host);
    if (literal) {
      if (!isAllowedAddress(host)) throw new ImageFetchError("blocked_address", `Address ${host} is not allowed`);
      return { address: host, family: literal === 6 ? 6 : 4 };
    }
    let addresses: ResolvedAddress[];
    try {
      addresses = await lookup(host);
    } catch (error) {
      throw new ImageFetchError("network", `Could not resolve ${host}`, { cause: error });
    }
    if (addresses.length === 0) throw new ImageFetchError("network", `No address for ${host}`);
    const refused = addresses.find(({ address }) => !isAllowedAddress(address));
    if (refused) throw new ImageFetchError("blocked_address", `${host} resolves to ${refused.address}, which is not allowed`);
    return addresses[0];
  }

  // One request to the checked address: a redirect, or the image body.
  function request(url: URL, target: ResolvedAddress): Promise<Hop> {
    // Connect to the address that was checked, never re-resolve the name.
    const pinnedLookup: LookupFunction = (_hostname, lookupOptions, callback) => {
      if (lookupOptions.all) callback(null, [{ address: target.address, family: target.family }]);
      else callback(null, target.address, target.family);
    };
    const client = url.protocol === "https:" ? https : http;

    return new Promise<Hop>((resolve, reject) => {
      let settled = false;
      const fail = (error: ImageFetchError) => {
        if (settled) return;
        settled = true;
        req.destroy();
        reject(error);
      };

      const req = client.request(
        url,
        {
          method: "GET",
          headers: { Accept: ACCEPT, "User-Agent": USER_AGENT },
          lookup: pinnedLookup,
          signal: controller.signal,
          agent: false,
        },
        (res) => {
          const status = res.statusCode ?? 0;
          if (REDIRECTS.has(status)) {
            settled = true;
            res.resume();
            req.destroy();
            resolve({ status, location: res.headers.location ?? null });
            return;
          }
          if (status !== 200) return fail(new ImageFetchError("http_error", `HTTP ${status}`));

          const declared = (res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
          const contentType = IMAGE_MEDIA_TYPES.find((type) => type === declared);
          if (!contentType) {
            return fail(new ImageFetchError("unsupported_type", `Content-Type "${declared}" is not a supported image`));
          }
          const length = Number(res.headers["content-length"]);
          if (Number.isFinite(length) && length > maxBytes) {
            return fail(new ImageFetchError("too_large", `The image is ${length} bytes (limit ${maxBytes})`));
          }

          const chunks: Buffer[] = [];
          let received = 0;
          res.on("data", (chunk: Buffer) => {
            received += chunk.length;
            if (received > maxBytes) {
              fail(new ImageFetchError("too_large", `The image is larger than ${maxBytes} bytes`));
              return;
            }
            chunks.push(chunk);
          });
          res.on("end", () => {
            if (settled) return;
            const bytes = Buffer.concat(chunks);
            const sniffed = sniffImageType(bytes);
            if (sniffed !== contentType) {
              return fail(
                new ImageFetchError("unsupported_type", `The bytes are ${sniffed ?? "not an image"}, not ${contentType}`),
              );
            }
            settled = true;
            resolve({ status, location: null, body: { bytes, contentType } });
          });
          res.on("error", (error) => onError(error));
        },
      );

      const onError = (error: unknown) => {
        if (controller.signal.aborted) return fail(stopped());
        fail(new ImageFetchError("network", error instanceof Error ? error.message : String(error), { cause: error }));
      };
      req.on("error", onError);
      req.end();
    });
  }
}
