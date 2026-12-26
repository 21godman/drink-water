export function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateKeyLocal(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function shiftDateKey(key: string, deltaDays: number): string {
  const date = parseDateKeyLocal(key);
  date.setDate(date.getDate() + deltaDays);
  return localDateKey(date);
}

export function isValidDateKey(key: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return false;
  const parsed = parseDateKeyLocal(key);
  return Number.isFinite(parsed.getTime()) && localDateKey(parsed) === key;
}

export function getRetentionBounds(reference = new Date()): {
  earliest: Date;
  latest: Date;
} {
  const earliest = new Date(reference);
  earliest.setHours(0, 0, 0, 0);
  earliest.setDate(earliest.getDate() - 6);

  return { earliest, latest: new Date(reference) };
}

export function isSameLocalDay(isoDate: string, reference: Date): boolean {
  return localDateKey(new Date(isoDate)) === localDateKey(reference);
}

export function toDateTimeLocal(isoDate: string): string {
  const date = new Date(isoDate);
  const offsetMs = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16);
}
