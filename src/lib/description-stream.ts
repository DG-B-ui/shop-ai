import { z } from "zod";

// Field-level deltas for a description that is being streamed. The server
// diffs successive partial objects and sends only what changed; the client
// applies the deltas. Shared by both sides, so it stays free of server code.

export const STRING_FIELDS = [
  "title",
  "shortDescription",
  "longDescription",
  "metaDescription",
] as const;
export type StringField = (typeof STRING_FIELDS)[number];
// A field as the live view tracks it: the bullets count as one field.
export type DescriptionField = StringField | "bullets";

// Schema order: the order Claude writes the fields in.
export const FIELD_ORDER = ["title", "shortDescription", "longDescription", "bullets", "metaDescription"] as const;

export interface PartialDescription {
  title?: string;
  shortDescription?: string;
  longDescription?: string;
  bullets?: string[];
  metaDescription?: string;
}

const op = z.enum(["append", "set"]);

export const fieldDeltaSchema = z.discriminatedUnion("field", [
  z.object({ field: z.enum(STRING_FIELDS), op, text: z.string() }),
  z.object({ field: z.literal("bullets"), index: z.number().int().min(0).max(50), op, text: z.string() }),
]);
export type FieldDelta = z.infer<typeof fieldDeltaSchema>;

// The known fields of a parsed partial object, with the right types only.
export function toPartialDescription(value: unknown): PartialDescription {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const result: PartialDescription = {};
  for (const field of STRING_FIELDS) {
    if (typeof source[field] === "string") result[field] = source[field];
  }
  if (Array.isArray(source.bullets)) {
    result.bullets = source.bullets.filter((bullet): bullet is string => typeof bullet === "string");
  }
  return result;
}

function stringDelta(prev: string | undefined, next: string): { op: "append" | "set"; text: string } | null {
  if (prev === next) return null;
  if (prev !== undefined && next.startsWith(prev)) return { op: "append", text: next.slice(prev.length) };
  return { op: "set", text: next };
}

export function diffPartial(prev: PartialDescription, next: PartialDescription): FieldDelta[] {
  const deltas: FieldDelta[] = [];
  for (const field of FIELD_ORDER) {
    if (field === "bullets") {
      next.bullets?.forEach((bullet, index) => {
        const change = stringDelta(prev.bullets?.[index], bullet);
        if (change) deltas.push({ field, index, ...change });
      });
      continue;
    }
    const value = next[field];
    if (value === undefined) continue;
    const change = stringDelta(prev[field], value);
    if (change) deltas.push({ field, ...change });
  }
  return deltas;
}

export function applyDeltas(partial: PartialDescription, deltas: FieldDelta[]): PartialDescription {
  const result: PartialDescription = { ...partial, bullets: partial.bullets && [...partial.bullets] };
  if (!result.bullets) delete result.bullets;
  for (const delta of deltas) {
    if (delta.field === "bullets") {
      const bullets = result.bullets ?? (result.bullets = []);
      bullets[delta.index] = delta.op === "append" ? (bullets[delta.index] ?? "") + delta.text : delta.text;
    } else {
      result[delta.field] = delta.op === "append" ? (result[delta.field] ?? "") + delta.text : delta.text;
    }
  }
  return result;
}
