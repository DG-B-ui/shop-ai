import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchPublicImage,
  ImageFetchError,
  isPublicAddress,
  sniffImageType,
  type FetchImageOptions,
  type ImageFetchErrorCode,
} from "./image-fetch";

// The real network is never used: a local server stands in for the image host,
// test host names resolve through an injected lookup, and the address policy
// lets the test server's 127.0.0.1 through while keeping every other rule.

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(60, 1)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(60, 2)]);
const GIF = Buffer.concat([Buffer.from("GIF89a", "ascii"), Buffer.alloc(60, 3)]);
const WEBP = Buffer.concat([Buffer.from("RIFF", "ascii"), Buffer.from([0x24, 0, 0, 0]), Buffer.from("WEBPVP8 ", "ascii"), Buffer.alloc(52, 4)]);
const HTML = Buffer.from("<!doctype html><html><body>Not found</body></html>");

type Handler = (req: IncomingMessage, res: ServerResponse) => void;
const routes = new Map<string, Handler>();
const requests: IncomingMessage[] = [];
let server: Server;
let port: number;
let bytesWritten = 0;

beforeAll(async () => {
  server = createServer((req, res) => {
    requests.push(req);
    const handler = routes.get(req.url ?? "");
    if (handler) handler(req, res);
    else res.writeHead(404, { "Content-Type": "text/html" }).end(HTML);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

beforeEach(() => {
  routes.clear();
  requests.length = 0;
  bytesWritten = 0;
});

const lookup = vi.fn(async (hostname: string) => {
  const table: Record<string, Array<{ address: string; family: 4 | 6 }>> = {
    "shop.test": [{ address: "127.0.0.1", family: 4 }],
    "cdn.shop.test": [{ address: "127.0.0.1", family: 4 }],
    "internal.test": [{ address: "10.0.0.5", family: 4 }],
    "rebind.test": [
      { address: "127.0.0.1", family: 4 },
      { address: "192.168.1.10", family: 4 },
    ],
  };
  const found = table[hostname];
  if (!found) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { code: "ENOTFOUND" });
  return found;
});

// The production rules, except that the test server (127.0.0.1 on a random
// port) is reachable.
function testOptions(extra: Partial<FetchImageOptions> = {}): FetchImageOptions {
  return {
    lookup,
    isAllowedAddress: (ip) => ip === "127.0.0.1" || isPublicAddress(ip),
    isAllowedPort: (p) => p === port || p === 80 || p === 443,
    ...extra,
  };
}

const at = (host: string, path: string) => `http://${host}:${port}${path}`;

function serve(path: string, body: Buffer, contentType = "image/jpeg", headers: Record<string, string> = {}) {
  routes.set(path, (_req, res) => {
    res.writeHead(200, { "Content-Type": contentType, "Content-Length": String(body.length), ...headers });
    res.end(body);
  });
}

function redirect(path: string, location: string, status = 302) {
  routes.set(path, (_req, res) => res.writeHead(status, { Location: location }).end());
}

async function failure(promise: Promise<unknown>): Promise<ImageFetchErrorCode> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ImageFetchError);
    return (error as ImageFetchError).code;
  }
  throw new Error("expected the fetch to fail");
}

describe("isPublicAddress", () => {
  it.each([
    "8.8.8.8",
    "151.101.1.69",
    "23.227.38.65",
    "2606:4700:4700::1111",
    "2a00:1450:4001:80b::200e",
    "::ffff:8.8.8.8",
  ])("allows the public address %s", (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });

  it.each([
    ["0.0.0.0", "this network"],
    ["10.1.2.3", "private"],
    ["100.64.0.1", "carrier-grade NAT"],
    ["127.0.0.1", "loopback"],
    ["127.255.255.254", "loopback"],
    ["169.254.169.254", "link-local / cloud metadata"],
    ["172.16.0.1", "private"],
    ["172.31.255.255", "private"],
    ["192.0.0.8", "IETF protocol assignments"],
    ["192.168.0.1", "private"],
    ["198.18.0.1", "benchmarking"],
    ["224.0.0.1", "multicast"],
    ["240.0.0.1", "reserved"],
    ["255.255.255.255", "broadcast"],
    ["::", "unspecified"],
    ["::1", "loopback"],
    ["fc00::1", "unique local"],
    ["fd12:3456::1", "unique local"],
    ["fe80::1", "link-local"],
    ["ff02::1", "multicast"],
    ["::ffff:127.0.0.1", "IPv4-mapped loopback"],
    ["::ffff:169.254.169.254", "IPv4-mapped metadata"],
    ["::ffff:7f00:1", "IPv4-mapped loopback, hex form"],
    ["64:ff9b::a00:1", "NAT64 of a private address"],
  ])("blocks %s (%s)", (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });

  it("blocks anything that isn't an IP address", () => {
    expect(isPublicAddress("example.com")).toBe(false);
    expect(isPublicAddress("")).toBe(false);
  });
});

describe("sniffImageType", () => {
  it.each([
    [JPEG, "image/jpeg"],
    [PNG, "image/png"],
    [GIF, "image/gif"],
    [WEBP, "image/webp"],
  ] as const)("recognizes the magic bytes of %#", (bytes, type) => {
    expect(sniffImageType(bytes)).toBe(type);
  });

  it("returns null for anything else", () => {
    expect(sniffImageType(HTML)).toBeNull();
    expect(sniffImageType(Buffer.from("RIFF0000WAVE"))).toBeNull();
    expect(sniffImageType(Buffer.alloc(0))).toBeNull();
  });
});

describe("fetchPublicImage", () => {
  it("returns the bytes, the type and the final URL", async () => {
    serve("/cana.jpg", JPEG);

    const image = await fetchPublicImage(at("shop.test", "/cana.jpg"), testOptions());

    expect(image.bytes.equals(JPEG)).toBe(true);
    expect(image.contentType).toBe("image/jpeg");
    expect(image.finalUrl).toBe(at("shop.test", "/cana.jpg"));
  });

  it("asks only for the four supported formats", async () => {
    serve("/cana.jpg", JPEG);

    await fetchPublicImage(at("shop.test", "/cana.jpg"), testOptions());

    expect(requests[0].headers.accept).toBe("image/jpeg,image/png,image/webp,image/gif");
  });

  it.each([
    ["/a.png", PNG, "image/png"],
    ["/a.gif", GIF, "image/gif"],
    ["/a.webp", WEBP, "image/webp"],
  ] as const)("accepts %s", async (path, bytes, type) => {
    serve(path, bytes, type);
    await expect(fetchPublicImage(at("shop.test", path), testOptions())).resolves.toMatchObject({ contentType: type });
  });

  it("accepts a content type with parameters, in any case", async () => {
    serve("/cana.jpg", JPEG, "Image/JPEG; charset=binary");
    await expect(fetchPublicImage(at("shop.test", "/cana.jpg"), testOptions())).resolves.toMatchObject({
      contentType: "image/jpeg",
    });
  });

  it("resolves the host once per hop and connects to the address it checked", async () => {
    serve("/cana.jpg", JPEG);
    lookup.mockClear();

    await fetchPublicImage(at("shop.test", "/cana.jpg"), testOptions());

    expect(lookup).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledWith("shop.test");
    expect(requests[0].headers.host).toBe(`shop.test:${port}`);
  });

  describe("URL rules", () => {
    it.each([
      "file:///etc/passwd",
      "data:image/png;base64,iVBORw0KGgo=",
      "ftp://shop.test/a.jpg",
      "javascript:alert(1)",
      "gopher://shop.test/",
      "not a url",
      "",
    ])("rejects %j before any request", async (url) => {
      lookup.mockClear();
      expect(await failure(fetchPublicImage(url, testOptions()))).toBe("invalid_url");
      expect(lookup).not.toHaveBeenCalled();
      expect(requests).toHaveLength(0);
    });

    it("rejects credentials in the URL", async () => {
      serve("/cana.jpg", JPEG);
      expect(await failure(fetchPublicImage(`http://user:secret@shop.test:${port}/cana.jpg`, testOptions()))).toBe(
        "invalid_url",
      );
      expect(requests).toHaveLength(0);
    });

    it("rejects ports other than 80 and 443 by default", async () => {
      lookup.mockClear();
      for (const url of ["http://shop.test:8080/a.jpg", "https://shop.test:22/a.jpg", "http://shop.test:6379/"]) {
        expect(await failure(fetchPublicImage(url, { lookup }))).toBe("invalid_url");
      }
      expect(lookup).not.toHaveBeenCalled();
    });
  });

  describe("address rules", () => {
    it.each([
      "http://127.0.0.1/a.jpg",
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.1/a.jpg",
      "http://[::1]/a.jpg",
      "http://[::ffff:127.0.0.1]/a.jpg",
      "http://2130706433/a.jpg",
      "http://0x7f.1/a.jpg",
      "http://0/a.jpg",
    ])("blocks the literal private address %s without a DNS lookup", async (url) => {
      lookup.mockClear();
      expect(await failure(fetchPublicImage(url, { lookup }))).toBe("blocked_address");
      expect(lookup).not.toHaveBeenCalled();
    });

    it("blocks a host that resolves to a private address", async () => {
      expect(await failure(fetchPublicImage("http://internal.test/a.jpg", { lookup }))).toBe("blocked_address");
    });

    it("blocks a host when any of its addresses is private (DNS rebinding)", async () => {
      serve("/cana.jpg", JPEG);
      expect(await failure(fetchPublicImage(at("rebind.test", "/cana.jpg"), testOptions()))).toBe("blocked_address");
      expect(requests).toHaveLength(0);
    });

    it("blocks localhost through the real resolver", async () => {
      expect(await failure(fetchPublicImage("http://localhost/a.jpg"))).toBe("blocked_address");
    });

    it("fails as unreachable when the host doesn't resolve", async () => {
      expect(await failure(fetchPublicImage("http://missing.test/a.jpg", testOptions()))).toBe("network");
    });
  });

  describe("redirects", () => {
    it("follows a relative redirect and a redirect to another allowed host", async () => {
      redirect("/old.jpg", "/new.jpg", 301);
      redirect("/new.jpg", at("cdn.shop.test", "/final.jpg"), 307);
      serve("/final.jpg", JPEG);

      const image = await fetchPublicImage(at("shop.test", "/old.jpg"), testOptions());

      expect(image.finalUrl).toBe(at("cdn.shop.test", "/final.jpg"));
      expect(requests.map((req) => req.url)).toEqual(["/old.jpg", "/new.jpg", "/final.jpg"]);
    });

    it("blocks a redirect to a literal private IP before connecting", async () => {
      redirect("/a.jpg", "http://169.254.169.254/latest/meta-data/");
      expect(await failure(fetchPublicImage(at("shop.test", "/a.jpg"), testOptions()))).toBe("blocked_address");
      expect(requests).toHaveLength(1);
    });

    it("blocks a redirect to a host that resolves to a private IP", async () => {
      redirect("/a.jpg", "http://internal.test/secret.jpg");
      lookup.mockClear();

      expect(await failure(fetchPublicImage(at("shop.test", "/a.jpg"), testOptions()))).toBe("blocked_address");
      expect(lookup).toHaveBeenCalledWith("internal.test");
      expect(requests).toHaveLength(1);
    });

    it.each(["file:///etc/passwd", "ftp://shop.test/a.jpg", `http://user:pw@shop.test/a.jpg`])(
      "rejects a redirect to %s",
      async (location) => {
        redirect("/a.jpg", location);
        expect(await failure(fetchPublicImage(at("shop.test", "/a.jpg"), testOptions()))).toBe("invalid_url");
      },
    );

    it("follows at most 3 redirects", async () => {
      redirect("/r0", "/r1");
      redirect("/r1", "/r2");
      redirect("/r2", "/r3");
      serve("/r3", JPEG);
      await expect(fetchPublicImage(at("shop.test", "/r0"), testOptions())).resolves.toMatchObject({
        contentType: "image/jpeg",
      });

      redirect("/r3", "/r4");
      serve("/r4", JPEG);
      expect(await failure(fetchPublicImage(at("shop.test", "/r0"), testOptions()))).toBe("too_many_redirects");
    });

    it("treats a redirect without a Location as an HTTP error", async () => {
      routes.set("/a.jpg", (_req, res) => res.writeHead(302).end());
      expect(await failure(fetchPublicImage(at("shop.test", "/a.jpg"), testOptions()))).toBe("http_error");
    });
  });

  describe("responses", () => {
    it.each([404, 403, 500])("fails on HTTP %i", async (status) => {
      routes.set("/a.jpg", (_req, res) => res.writeHead(status, { "Content-Type": "image/jpeg" }).end(JPEG));
      expect(await failure(fetchPublicImage(at("shop.test", "/a.jpg"), testOptions()))).toBe("http_error");
    });

    it.each(["text/html", "image/svg+xml", "image/avif", "application/octet-stream", ""])(
      "rejects the content type %j",
      async (type) => {
        routes.set("/a", (_req, res) => {
          res.writeHead(200, type ? { "Content-Type": type } : {});
          res.end(JPEG);
        });
        expect(await failure(fetchPublicImage(at("shop.test", "/a"), testOptions()))).toBe("unsupported_type");
      },
    );

    it("rejects an image content type whose bytes are HTML", async () => {
      serve("/a.jpg", HTML, "image/jpeg");
      expect(await failure(fetchPublicImage(at("shop.test", "/a.jpg"), testOptions()))).toBe("unsupported_type");
    });

    it("rejects bytes of a different image format than the content type says", async () => {
      serve("/a.png", JPEG, "image/png");
      expect(await failure(fetchPublicImage(at("shop.test", "/a.png"), testOptions()))).toBe("unsupported_type");
    });

    it("rejects a Content-Length over the limit without reading the body", async () => {
      routes.set("/big.jpg", (_req, res) => {
        res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": "50000000" });
        res.write(JPEG);
        // Never finishes: the client must not wait for the body.
      });
      expect(await failure(fetchPublicImage(at("shop.test", "/big.jpg"), testOptions({ maxBytes: 1_000 })))).toBe(
        "too_large",
      );
    });

    it("stops reading a body without a length as soon as it crosses the limit", async () => {
      const total = 32 * 1024 * 1024;
      const chunk = Buffer.alloc(64 * 1024, 7);
      const finished = new Promise<void>((resolve) => {
        routes.set("/stream.jpg", (_req, res) => {
          res.writeHead(200, { "Content-Type": "image/jpeg" }); // chunked, no length
          res.on("close", resolve);
          const pump = () => {
            while (bytesWritten < total && !res.destroyed) {
              const ok = res.write(bytesWritten === 0 ? Buffer.concat([JPEG, chunk]) : chunk);
              bytesWritten += chunk.length;
              if (!ok) return void res.once("drain", pump);
            }
            res.end();
          };
          pump();
        });
      });

      expect(
        await failure(fetchPublicImage(at("shop.test", "/stream.jpg"), testOptions({ maxBytes: 256 * 1024 }))),
      ).toBe("too_large");
      await finished;
      expect(bytesWritten).toBeLessThan(total);
    });

    it("accepts a body exactly at the limit", async () => {
      serve("/exact.jpg", JPEG);
      await expect(
        fetchPublicImage(at("shop.test", "/exact.jpg"), testOptions({ maxBytes: JPEG.length })),
      ).resolves.toMatchObject({ contentType: "image/jpeg" });
    });
  });

  describe("time and cancel", () => {
    it("times out when the server never answers", async () => {
      routes.set("/slow.jpg", () => {});
      const started = Date.now();
      expect(await failure(fetchPublicImage(at("shop.test", "/slow.jpg"), testOptions({ timeoutMs: 200 })))).toBe(
        "timeout",
      );
      expect(Date.now() - started).toBeLessThan(2_000);
    });

    it("times out when the body stalls after the headers (the limit covers the whole fetch)", async () => {
      routes.set("/stall.jpg", (_req, res) => {
        res.writeHead(200, { "Content-Type": "image/jpeg", "Content-Length": "100000" });
        res.write(JPEG);
      });
      expect(await failure(fetchPublicImage(at("shop.test", "/stall.jpg"), testOptions({ timeoutMs: 200 })))).toBe(
        "timeout",
      );
    });

    it("fails with cancelled when the signal aborts mid-fetch", async () => {
      const controller = new AbortController();
      routes.set("/slow.jpg", () => setTimeout(() => controller.abort(), 20));
      expect(
        await failure(fetchPublicImage(at("shop.test", "/slow.jpg"), testOptions({ signal: controller.signal }))),
      ).toBe("cancelled");
    });

    it("fails with cancelled without a request when the signal is already aborted", async () => {
      serve("/cana.jpg", JPEG);
      const controller = new AbortController();
      controller.abort();
      expect(
        await failure(fetchPublicImage(at("shop.test", "/cana.jpg"), testOptions({ signal: controller.signal }))),
      ).toBe("cancelled");
      expect(requests).toHaveLength(0);
    });
  });
});
