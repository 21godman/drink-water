import type { AppLanguage, ReminderSettings } from "../types";

const HALF_HOUR_TIME_PATTERN = /^(?:[01]\d|2[0-3]):(?:00|30)$/;

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function isFinitePositiveNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function parsePositiveNumber(value: string): number | null {
  const parsed = Number(value);
  return isFinitePositiveNumber(parsed) ? parsed : null;
}

export function isAppLanguage(value: unknown): value is AppLanguage {
  return value === "en" || value === "zh-TW" || value === "th";
}

export function isHalfHourTime(value: unknown): value is string {
  return typeof value === "string" && HALF_HOUR_TIME_PATTERN.test(value);
}

export function isHalfHourScheduleValid(settings: ReminderSettings): boolean {
  return (
    isHalfHourTime(settings.startTime) &&
    isHalfHourTime(settings.endTime) &&
    settings.startTime < settings.endTime
  );
}

export function isReminderSettingsEqual(
  first: ReminderSettings,
  second: ReminderSettings,
): boolean {
  return (
    first.enabled === second.enabled &&
    first.startTime === second.startTime &&
    first.endTime === second.endTime &&
    first.intervalMinutes === second.intervalMinutes
  );
}
