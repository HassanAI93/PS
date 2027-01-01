// === [BLOCK 1: توقيت القاهرة وتنسيق التاريخ بالإنجليزية] ===
export const CAIRO_TIMEZONE = "Africa/Cairo";

export function getCairoDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: CAIRO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function getCairoMonthString(date: Date = new Date()): string {
  return getCairoDateString(date).slice(0, 7);
}

export function formatEnglishTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: CAIRO_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}
// === [/BLOCK 1] ===

// === [BLOCK 2: تنسيق العدادات والساعات والأرقام بالإنجليزية] ===
export function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, "0")).join(":");
}

export function formatMinutesHM(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export function formatHoursDecimal(totalMinutes: number): string {
  return (Math.max(0, totalMinutes) / 60).toFixed(1);
}

export function formatMoney(value: number): string {
  const num = Number(value || 0);
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}
// === [/BLOCK 2] ===