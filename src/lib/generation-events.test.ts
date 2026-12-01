import { describe, expect, it } from "vitest";
import {
  createEventStreamParser,
  descriptionDtoSchema,
  encodeEvent,
  InvalidStreamEventError,
  type GenerationEvent,
} from "./generation-events";

const description = {
  id: "0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9",
  productId: "3f2b8c1e-5a4d-4e6f-9b7a-1c2d3e4f5a6b",
  version: 2,
  status: "draft" as const,
  title: "Cană ceramică",
  shortDescription: "Scurt",
  longDescription: "<p>Lung</p>",
  bullets: ["Unu", "Doi", "Trei"],
  metaDescription: "Meta",
  language: "ro" as const,
  source: "generated" as const,
  parentId: null,
  model: "claude-haiku-5-5",
  photoUsed: true,
  createdAt: "2026-11-12T10:00:00.000Z",
};

const events: GenerationEvent[] = [
  { type: "started", remaining: 9 },
  { type: "notice", code: "photo_unreachable" },
  {
    type: "delta",
    deltas: [
      { field: "title", op: "set", text: "Ca" },
      { field: "bullets", index: 0, op: "append", text: "nă\nnou \"rând\"" },
    ],
  },
  { type: "retrying" },
  { type: "done", description, remaining: 9 },
  { type: "error", code: "spend_limit" },
];

describe("encodeEvent", () => {
  it("writes an SSE frame with the event name and JSON data", () => {
    expect(encodeEvent({ type: "started", remaining: 3 })).toBe(
      'event: started\ndata: {"type":"started","remaining":3}\n\n',
    );
  });
});

describe("createEventStreamParser", () => {
  it.each(events.map((event) => [event.type, event] as const))(
    "round-trips a %s event",
    (_type, event) => {
      expect(createEventStreamParser().push(encodeEvent(event))).toEqual([event]);
    },
  );

  it("parses several events from one chunk, in order", () => {
    expect(createEventStreamParser().push(events.map(encodeEvent).join(""))).toEqual(events);
  });

  it("holds an event split across chunks until it completes", () => {
    const text = encodeEvent(events[2]);
    const parser = createEventStreamParser();
    expect(parser.push(text.slice(0, 5))).toEqual([]);
    expect(parser.push(text.slice(5, 40))).toEqual([]);
    expect(parser.push(text.slice(40, -1))).toEqual([]);
    expect(parser.push(text.slice(-1))).toEqual([events[2]]);
  });

  it("accepts CRLF line endings", () => {
    const text = encodeEvent(events[0]).replace(/\n/g, "\r\n");
    expect(createEventStreamParser().push(text)).toEqual([events[0]]);
  });

  it("ignores SSE comment lines", () => {
    expect(createEventStreamParser().push(": ping\n\n" + encodeEvent(events[0]))).toEqual([events[0]]);
  });

  it.each([
    ["an unknown event type", 'event: nope\ndata: {"type":"nope"}\n\n'],
    ["data that is not JSON", "event: started\ndata: {oops\n\n"],
    ["data that fails the schema", 'event: started\ndata: {"type":"started","remaining":"x"}\n\n'],
    ["an event name that differs from the data", 'event: retrying\ndata: {"type":"started","remaining":1}\n\n'],
    ["an unknown error code", 'event: error\ndata: {"type":"error","code":"boom"}\n\n'],
  ])("rejects %s", (_label, text) => {
    expect(() => createEventStreamParser().push(text)).toThrow(InvalidStreamEventError);
  });
});

describe("descriptionDtoSchema", () => {
  it("accepts an edited version: a parent and no model", () => {
    const edited = {
      ...description,
      version: 3,
      source: "edited",
      parentId: description.id,
      model: null,
    };
    expect(descriptionDtoSchema.parse(edited)).toEqual(edited);
  });

  it("requires the source", () => {
    const withoutSource: Partial<typeof description> = { ...description };
    delete withoutSource.source;
    expect(descriptionDtoSchema.safeParse(withoutSource).success).toBe(false);
  });

  it("rejects an unknown source", () => {
    expect(descriptionDtoSchema.safeParse({ ...description, source: "imported" }).success).toBe(false);
  });
});

describe("photo input (task 5)", () => {
  it("round-trips every photo notice code", () => {
    for (const code of ["photo_unreachable", "photo_unsupported", "photo_too_large"] as const) {
      const parser = createEventStreamParser();
      expect(parser.push(encodeEvent({ type: "notice", code }))).toEqual([{ type: "notice", code }]);
    }
  });

  it("rejects an unknown notice code", () => {
    const parser = createEventStreamParser();
    expect(() => parser.push(`event: notice
data: {"type":"notice","code":"photo_blurry"}

`)).toThrow(
      InvalidStreamEventError,
    );
  });

  it("requires photoUsed on a description", () => {
    const withoutPhoto: Partial<typeof description> = { ...description };
    delete withoutPhoto.photoUsed;
    expect(descriptionDtoSchema.safeParse(withoutPhoto).success).toBe(false);
  });
});
