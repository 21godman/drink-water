import webpush from "web-push";
import { handleCors } from "../_shared/cors.ts";
import { errorResponse, jsonResponse } from "../_shared/http.ts";
import { createAdminClient } from "../_shared/supabase.ts";
import { safeErrorMessage } from "../_shared/validation.ts";
import { notificationMessage } from "../_shared/notification-copy.ts";
import {
  processDeliveries,
  PUSH_TIMEOUT_MS,
  type Delivery,
} from "../_shared/delivery-runner.ts";

function requiredEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function constantTimeEqual(left: string, right: string): boolean {
  const encoder = new TextEncoder();
  const leftBytes = encoder.encode(left);
  const rightBytes = encoder.encode(right);
  const length = Math.max(leftBytes.length, rightBytes.length);
  let difference = leftBytes.length ^ rightBytes.length;
  for (let index = 0; index < length; index += 1) {
    difference |=
      (leftBytes[index] ?? 0) ^ (rightBytes[index] ?? 0);
  }
  return difference === 0;
}

Deno.serve(async (request) => {
  const cors = handleCors(request);
  if (cors) return cors;
  if (request.method !== "POST") {
    return errorResponse("method_not_allowed", "只接受 POST。", 405);
  }

  try {
    const suppliedSecret = request.headers.get("x-cron-secret") ?? "";
    const expectedSecret = requiredEnv("CRON_SECRET");
    if (!constantTimeEqual(suppliedSecret, expectedSecret)) {
      return errorResponse("unauthorized", "排程驗證失敗。", 401);
    }

    webpush.setVapidDetails(
      requiredEnv("VAPID_SUBJECT"),
      requiredEnv("VAPID_PUBLIC_KEY"),
      requiredEnv("VAPID_PRIVATE_KEY"),
    );

    const admin = createAdminClient();
    const { data, error } = await admin.rpc("claim_due_deliveries", {
      claim_time: new Date().toISOString(),
      claim_limit: 100,
    });
    if (error) throw error;

    const summary = await processDeliveries((data ?? []) as Delivery[], {
      begin: async (id) => {
        const { data: allowed, error: beginError } = await admin.rpc(
          "begin_notification_delivery", { starting_delivery_id: id },
        );
        if (beginError) throw beginError;
        return allowed === true;
      },
      send: (delivery) => webpush.sendNotification(
        {
          endpoint: delivery.endpoint,
          keys: { p256dh: delivery.p256dh, auth: delivery.auth },
        },
        JSON.stringify({
          ...notificationMessage(delivery.language),
          url: "./",
          tag: "drink-water-reminder",
        }),
        { TTL: 300, urgency: "normal", timeout: PUSH_TIMEOUT_MS },
      ),
      finish: async (id, result) => {
        const { error: finishError } = await admin.rpc("finish_notification_delivery", {
          finished_delivery_id: id,
          delivery_success: result.success,
          delivery_permanent_failure: result.permanent,
          delivery_response_status: result.statusCode,
          delivery_error_message: result.message,
        });
        if (finishError) throw finishError;
      },
      reportError: (id, finishError) => {
        console.error("failed to update delivery", id, safeErrorMessage(finishError));
      },
    });
    return jsonResponse(summary);
  } catch (error) {
    console.error("send-reminders failed", safeErrorMessage(error));
    return errorResponse("server_error", "提醒排程執行失敗。", 500);
  }
});
