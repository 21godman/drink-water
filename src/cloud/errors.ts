import { translate, type TranslationKey } from "../i18n";
import type { AppLanguage } from "../types";

type FunctionErrorPayload = {
  error?: { code?: string; message?: string };
};

const SERVER_ERROR_CODE_KEYS: Partial<Record<string, TranslationKey>> = {
  rate_limited: "cloud.error.rateLimited",
  invalid_code: "cloud.error.invalidCode",
  unauthorized: "cloud.error.unauthorized",
  owner_required: "cloud.error.ownerRequired",
  member_not_found: "cloud.error.memberNotFound",
  active_member_required: "cloud.error.activeMemberRequired",
  active_subscription_required: "cloud.error.activeSubscriptionRequired",
  subscription_expired: "cloud.error.subscriptionExpired",
  push_failed: "cloud.error.pushFailed",
  invalid_settings: "cloud.error.invalidSettings",
  invalid_subscription: "cloud.error.invalidSubscription",
  invalid_endpoint: "cloud.error.invalidSubscription",
  invalid_language: "cloud.error.invalidLanguage",
  invalid_member: "cloud.error.invalidMember",
};

export async function extractFunctionErrorMessage(
  error: unknown,
  fallback: string,
  language: AppLanguage,
): Promise<string> {
  const context = (error as { context?: unknown })?.context;
  if (context instanceof Response) {
    try {
      const payload = (await context.clone().json()) as FunctionErrorPayload;
      const code = payload.error?.code;
      const key = code ? SERVER_ERROR_CODE_KEYS[code] : undefined;
      if (key) {
        return translate(language, key);
      }
    } catch {
      // Use the stable reader-facing fallback below.
    }
  }
  return fallback;
}
