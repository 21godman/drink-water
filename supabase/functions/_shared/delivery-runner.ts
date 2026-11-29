import type { NotificationLanguage } from "./notification-copy.ts";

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

export async function processDeliveries(deliveries: Delivery[], operations: DeliveryOperations) {
  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let finishErrors = 0;

  for (const delivery of deliveries) {
    let result: DeliveryResult;
    try {
      if (!await operations.begin(delivery.delivery_id)) {
        skipped += 1;
        continue;
      }
      const response = await operations.send(delivery);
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
  }
  return { claimed: deliveries.length, sent, failed, skipped, finishErrors };
}
