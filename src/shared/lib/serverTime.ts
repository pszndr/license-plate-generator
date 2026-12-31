import type { ServerTime } from "../../../shared/protocol.ts";

export type { ServerTime } from "../../../shared/protocol.ts";

// Building a formatter is costly and the clock is formatted on every render.
const formatters = new Map<string, Intl.DateTimeFormat>();

// Formats the server's clock in the viewer's language, keeping the server's
// time zone so the displayed time is still the server's local time.
export function formatServerTime(
  { instant, timeZone }: ServerTime,
  language: string
): string {
  const key = `${language} ${timeZone}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone,
      timeZoneName: "short"
    });
    formatters.set(key, formatter);
  }
  return formatter.format(new Date(instant));
}
