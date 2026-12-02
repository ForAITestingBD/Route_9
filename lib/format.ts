import { formatInTimeZone } from "date-fns-tz";

const TZ = process.env.APP_TIMEZONE || "Asia/Dhaka";

/** Server-side clock helper; keeps impure calls out of component bodies. */
export function nowMs(): number {
  return Date.now();
}

export function dhakaNow(): Date {
  return new Date();
}

/** 12-hour clock in Asia/Dhaka. `bn` uses the browser's Bangla locale. */
export function formatTime(value: string | Date | null | undefined, locale = "en"): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  if (locale === "bn") {
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: TZ,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  }
  return formatInTimeZone(date, TZ, "h:mm a");
}

export function formatDate(value: string | Date | null | undefined, locale = "en"): string {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "—";
  if (locale === "bn") {
    return new Intl.DateTimeFormat("bn-BD", {
      timeZone: TZ,
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(date);
  }
  return formatInTimeZone(date, TZ, "d MMM yyyy");
}

export function formatDateTime(value: string | Date | null | undefined, locale = "en"): string {
  if (!value) return "—";
  return `${formatDate(value, locale)}, ${formatTime(value, locale)}`;
}

/** Format a Postgres `time` value (e.g. "07:30:00") without applying a timezone shift. */
export function formatClockTime(value: string | null | undefined, locale = "en"): string {
  if (!value) return "—";
  const match = value.match(/^(\d{1,2}):(\d{2})/);
  if (!match) return "—";
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const date = new Date(Date.UTC(2000, 0, 1, hour, minute));
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    timeZone: "UTC",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/** Asia/Dhaka calendar date as YYYY-MM-DD (for date inputs and DB date columns). */
export function dhakaDateString(date: Date = new Date()): string {
  return formatInTimeZone(date, TZ, "yyyy-MM-dd");
}

export function addDays(dateString: string, days: number): string {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatDistance(meters: number | null | undefined): string {
  if (meters === null || meters === undefined || !Number.isFinite(meters)) return "—";
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatLastSeen(
  iso: string | Date | number | null | undefined,
  now = Date.now(),
): string {
  if (iso === null || iso === undefined) return "never";
  const then =
    typeof iso === "string" ? new Date(iso).getTime() : typeof iso === "number" ? iso : iso.getTime();
  if (!Number.isFinite(then)) return "never";
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 10) return "just now";
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return `${hours}h ago`;
}

export function weekdayLabels(locale = "en"): Array<{ iso: number; label: string }> {
  const labelsEn = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const labelsBn = ["সোম", "মঙ্গল", "বুধ", "বৃহঃ", "শুক্র", "শনি", "রবি"];
  return (locale === "bn" ? labelsBn : labelsEn).map((label, index) => ({
    iso: index + 1,
    label,
  }));
}
