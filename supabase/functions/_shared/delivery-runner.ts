import type { NotificationLanguage } from "./notification-copy.ts";
import { isPushEndpoint } from "./validation.ts";

export const PUSH_TIMEOUT_MS = 10_000;
// 100 claimed deliveries / 10 workers * 10 seconds stays inside the two-minute
// window that begin_notification_delivery enforces.
const DELIVERY_CONCURRENCY = 10;

export type Delivery = {
  delivery_id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  attempt_count: number;
  language: NotificationLanguage;
};

export type DeliveryResult = {
  success: boolean;
  permanent: boolean;
  statusCode: number | null;
  message: string | null;
};

type DeliveryOperations = {
  begin: (id: number) => Promise<boolean>;
  send: (delivery: Delivery) => Promise<{ statusCode: number }>;
  finish: (id: number, result: DeliveryResult) => Promise<void>;
  reportError: (id: number, error: unknown) => void;
};

export function pushFailure(error: unknown): DeliveryResult {
  const candidate = error as { statusCode?: unknown; message?: unknown } | null;
  const statusCode = typeof candidate?.statusCode === "number" ? candidate.statusCode : null;
  return {
    success: false,
    permanent: statusCode === 404 || statusCode === 410,
    statusCode,
    message: typeof candidate?.message === "string" ? candidate.message : "web_push_failed",
  };
}

// The web-push timeout only covers an idle socket. This one covers the whole
// request, so a response that trickles in cannot hold up the batch.
export async function withDeadline<T>(
  operation: Promise<T>,
  timeoutMs = PUSH_TIMEOUT_MS,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("push_deadline_exceeded")),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function processDeliveries(deliveries: Delivery[], operations: DeliveryOperations) {
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let finishErrors = 0;

  const processOne = async (delivery: Delivery) => {
    let result: DeliveryResult;
    try {
      // Rows saved before the endpoint allowlist existed are checked here too.
      if (!isPushEndpoint(delivery.endpoint)) {
        throw new Error("push_endpoint_not_allowed");
      }
      if (!await operations.begin(delivery.delivery_id)) {
        skipped += 1;
        return;
      }
      const response = await withDeadline(operations.send(delivery));
      result = { success: true, permanent: false, statusCode: response.statusCode, message: null };
      sent += 1;
    } catch (error) {
      result = pushFailure(error);
      failed += 1;
    }

    // Failure to save a successful send is NOT a push failure. Never re-send
    // or issue a contradictory failure update when this database call fails.
    try {
      await operations.finish(delivery.delivery_id, result);
    } catch (error) {
      finishErrors += 1;
      operations.reportError(delivery.delivery_id, error);
    }
  };

  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < deliveries.length) {
      const delivery = deliveries[nextIndex];
      nextIndex += 1;
      await processOne(delivery);
    }
  };
  await Promise.all(
    Array.from(
      { length: Math.min(DELIVERY_CONCURRENCY, deliveries.length) },
      worker,
    ),
  );
  return { claimed: deliveries.length, sent, failed, skipped, finishErrors };
}
