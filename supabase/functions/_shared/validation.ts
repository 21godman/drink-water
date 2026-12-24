export type ReminderSettingsInput = {
  enabled: boolean;
  startTime: string;
  endTime: string;
  intervalMinutes: 30 | 60 | 90;
  timeZone: string;
};

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):(?:00|30)$/;

// The server sends requests to these endpoints, so only the push services that
// browsers really use are allowed. Anything else would let a member point the
// server at an address of their choice.
const PUSH_SERVICE_HOSTS = new Set([
  "fcm.googleapis.com", // Chrome and other Chromium browsers
  "updates.push.services.mozilla.com", // Firefox
]);
const PUSH_SERVICE_HOST_SUFFIXES = [
  ".push.apple.com", // Safari and iOS
  ".notify.windows.com", // Edge
];

// Match the raw text instead of using a URL parser: web-push uses a different
// parser, and the two can disagree about the host of an unusual URL. This form
// also rules out user info and custom ports.
const PUSH_ENDPOINT_PATTERN = /^https:\/\/([a-z0-9.-]+)\/[\x21-\x7e]+$/;

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  const host = PUSH_ENDPOINT_PATTERN.exec(value)?.[1];
  return (
    host !== undefined &&
    (PUSH_SERVICE_HOSTS.has(host) ||
      PUSH_SERVICE_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix)))
  );
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  );
}

export function isReminderSettingsInput(
  value: unknown,
): value is ReminderSettingsInput {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.enabled === "boolean" &&
    typeof candidate.startTime === "string" &&
    typeof candidate.endTime === "string" &&
    TIME_PATTERN.test(candidate.startTime) &&
    TIME_PATTERN.test(candidate.endTime) &&
    candidate.startTime < candidate.endTime &&
    (candidate.intervalMinutes === 30 ||
      candidate.intervalMinutes === 60 ||
      candidate.intervalMinutes === 90) &&
    typeof candidate.timeZone === "string" &&
    candidate.timeZone.length > 0 &&
    candidate.timeZone.length <= 100
  );
}

export function isPushSubscriptionInput(value: unknown): value is {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
} {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Record<string, unknown>;
  if (!candidate.keys || typeof candidate.keys !== "object") return false;
  const keys = candidate.keys as Record<string, unknown>;
  return (
    isPushEndpoint(candidate.endpoint) &&
    (candidate.expirationTime === undefined ||
      candidate.expirationTime === null ||
      (typeof candidate.expirationTime === "number" &&
        Number.isSafeInteger(candidate.expirationTime) &&
        candidate.expirationTime >= 0)) &&
    typeof keys.p256dh === "string" &&
    keys.p256dh.length > 0 &&
    keys.p256dh.length <= 512 &&
    typeof keys.auth === "string" &&
    keys.auth.length > 0 &&
    keys.auth.length <= 256
  );
}

export function safeErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "unknown_error";
}
