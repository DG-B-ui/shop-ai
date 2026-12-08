import { createHash } from "node:crypto";

// Ids of the public demo shop's rows (task 7.5): UUIDs derived from a
// namespaced key, so every seed writes the same ids (shared demo links never
// break) and they can't collide with the random ids of other shops. No
// database import, so the static landing page can link to a demo product.

const ID_NAMESPACE = "casa-livezii";

function uuidFromKey(key: string): string {
  const hash = createHash("sha1").update(key).digest();
  // The layout of an RFC 9562 name-based UUID: version 5, variant 10xx.
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export const demoShopId = (): string => uuidFromKey(`${ID_NAMESPACE}:shop`);
export const demoProductId = (handle: string): string => uuidFromKey(`${ID_NAMESPACE}:${handle}`);
export const demoDescriptionId = (handle: string, version: number): string =>
  uuidFromKey(`${ID_NAMESPACE}:${handle}:v${version}`);
