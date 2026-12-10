export type ServerTime = {
  instant: string;
  timeZone: string;
};

// Formats the server's clock in the viewer's language, keeping the server's
// time zone so the displayed time is still the server's local time.
export function formatServerTime(
  { instant, timeZone }: ServerTime,
  language: string
): string {
  return new Intl.DateTimeFormat(language, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone,
    timeZoneName: "short"
  }).format(new Date(instant));
}
