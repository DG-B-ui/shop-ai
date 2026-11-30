// Calendar days in Europe/Bucharest, where the usage limits reset. DST is
// handled by the platform's time zone data (Intl), not by fixed offsets.

const TIME_ZONE = "Europe/Bucharest";

const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});

function localParts(date: Date) {
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((part) => [part.type, Number(part.value)]),
  ) as Record<"year" | "month" | "day" | "hour" | "minute" | "second", number>;
  return parts;
}

// Milliseconds the local clock is ahead of UTC at this instant.
function offsetAt(date: Date): number {
  const p = localParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - (date.getTime() - date.getUTCMilliseconds());
}

// The UTC instant of local midnight on the given local calendar date. Romania
// changes clocks at 03:00/04:00, never at midnight, so the offset at midnight
// is unambiguous; the second pass picks it up when it differs from `hint`'s.
function localMidnight(year: number, month: number, day: number, hint: Date): Date {
  const wallClock = Date.UTC(year, month - 1, day);
  const guess = new Date(wallClock - offsetAt(hint));
  return new Date(wallClock - offsetAt(guess));
}

// Start of the local day that contains `now`.
export function bucharestDayStart(now: Date): Date {
  const p = localParts(now);
  return localMidnight(p.year, p.month, p.day, now);
}

// The next local midnight after `now` (when the limits reset).
export function nextBucharestMidnight(now: Date): Date {
  const p = localParts(now);
  return localMidnight(p.year, p.month, p.day + 1, now);
}

// The local calendar date of `now` as YYYY-MM-DD (e.g. for file names).
export function bucharestDate(now: Date): string {
  const p = localParts(now);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}
