import { withCors } from "../_shared/cors.ts";
import { errorResponse, jsonResponse, readJson } from "../_shared/http.ts";
import {
  createAdminClient,
  requireUser,
  userAuthError,
} from "../_shared/supabase.ts";
import { isUuid, safeErrorMessage } from "../_shared/validation.ts";

type MemberRow = {
  member_id: string;
  role: string;
  joined_at: string;
  reminders_enabled: boolean;
  push_host: string | null;
};

Deno.serve(withCors(async (request) => {
  if (request.method !== "GET" && request.method !== "DELETE") {
    return errorResponse("method_not_allowed", "只接受 GET 或 DELETE。", 405);
  }

  try {
    const user = await requireUser(request);
    const admin = createAdminClient();

    if (request.method === "GET") {
      const { data, error } = await admin.rpc("list_member_devices", {
        requesting_user_id: user.id,
      });
      if (error) throw error;
      return jsonResponse({
        members: ((data ?? []) as MemberRow[]).map((row) => ({
          id: row.member_id,
          role: row.role,
          joinedAt: row.joined_at,
          remindersEnabled: row.reminders_enabled,
          pushHost: row.push_host,
        })),
      });
    }

    const memberId = (await readJson<{ memberId?: unknown }>(request))?.memberId;
    if (!isUuid(memberId)) {
      return errorResponse("invalid_member", "裝置資料格式不正確。");
    }
    const { error } = await admin.rpc("remove_member_device", {
      requesting_user_id: user.id,
      target_user_id: memberId,
    });
    if (error) throw error;
    return jsonResponse({ removed: true });
  } catch (error) {
    if (userAuthError(error)) {
      return errorResponse("unauthorized", "登入狀態無效。", 401);
    }
    const message = (error as { message?: string } | null)?.message ?? "";
    if (message.includes("owner_required")) {
      return errorResponse("owner_required", "只有 owner 可以管理裝置。", 403);
    }
    if (message.includes("member_not_found")) {
      return errorResponse("member_not_found", "這台裝置已經移除了。", 404);
    }
    console.error("members failed", safeErrorMessage(error));
    return errorResponse("server_error", "暫時無法管理裝置。", 500);
  }
}));
