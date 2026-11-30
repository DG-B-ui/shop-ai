import { describe, expect, it } from "vitest";
import { bucharestDate, bucharestDayStart, nextBucharestMidnight } from "./bucharest-day";

const at = (iso: string) => new Date(iso);

describe("bucharestDayStart", () => {
  it("winter (UTC+2): 21:59Z is still the same local day, 22:00Z starts the next", () => {
    expect(bucharestDayStart(at("2026-01-15T21:59:59Z"))).toEqual(at("2026-01-14T22:00:00Z"));
    expect(bucharestDayStart(at("2026-01-15T22:00:00Z"))).toEqual(at("2026-01-15T22:00:00Z"));
  });

  it("summer (UTC+3): 20:59Z is still the same local day, 21:00Z starts the next", () => {
    expect(bucharestDayStart(at("2026-07-15T20:59:59Z"))).toEqual(at("2026-07-14T21:00:00Z"));
    expect(bucharestDayStart(at("2026-07-15T21:00:00Z"))).toEqual(at("2026-07-15T21:00:00Z"));
  });

  it("DST start day (2026-03-29): the day began at UTC+2", () => {
    expect(bucharestDayStart(at("2026-03-29T12:00:00Z"))).toEqual(at("2026-03-28T22:00:00Z"));
  });

  it("DST end day (2026-10-25): the day began at UTC+3", () => {
    expect(bucharestDayStart(at("2026-10-25T12:00:00Z"))).toEqual(at("2026-10-24T21:00:00Z"));
  });

  it("returns the same instant for an exact local midnight", () => {
    expect(bucharestDayStart(at("2026-11-11T22:00:00Z"))).toEqual(at("2026-11-11T22:00:00Z"));
  });
});

describe("nextBucharestMidnight", () => {
  it("is the next local midnight in winter and summer", () => {
    expect(nextBucharestMidnight(at("2026-01-15T10:00:00Z"))).toEqual(at("2026-01-15T22:00:00Z"));
    expect(nextBucharestMidnight(at("2026-07-15T10:00:00Z"))).toEqual(at("2026-07-15T21:00:00Z"));
  });

  it("handles the 23-hour DST start day and the 25-hour DST end day", () => {
    expect(nextBucharestMidnight(at("2026-03-29T12:00:00Z"))).toEqual(at("2026-03-29T21:00:00Z"));
    expect(nextBucharestMidnight(at("2026-10-25T12:00:00Z"))).toEqual(at("2026-10-25T22:00:00Z"));
  });

  it("at exactly midnight, returns the following midnight", () => {
    expect(nextBucharestMidnight(at("2026-11-11T22:00:00Z"))).toEqual(at("2026-11-12T22:00:00Z"));
  });
});

describe("bucharestDate", () => {
  it.each([
    ["midday", "2026-11-30T10:00:00Z", "2026-11-30"],
    ["after local midnight in winter (UTC+2)", "2026-11-30T22:30:00Z", "2026-12-01"],
    ["after local midnight in summer (UTC+3)", "2026-07-31T21:30:00Z", "2026-08-01"],
    ["before local midnight in summer", "2026-07-31T20:30:00Z", "2026-07-31"],
  ])("gives the local calendar date, %s", (_label, instant, expected) => {
    expect(bucharestDate(new Date(instant))).toBe(expected);
  });
});
