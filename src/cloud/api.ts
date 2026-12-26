import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  GeneratedInvite,
  MemberDevice,
  MembershipRole,
} from "../cloudTypes";
import {
  pushSubscriptionUsesVapidKey,
  reminderSettingsFromCloud,
  reminderSettingsPayload,
} from "../cloudUtils";
import { translate, type TranslationKey } from "../i18n";
import { cloudConfiguration } from "../supabaseClient";
import type { AppLanguage, ReminderSettings } from "../types";
import { isReminderSettingsEqual } from "../utils/validation";
import { extractFunctionErrorMessage } from "./errors";
import { getBrowserPushSubscription } from "./push";

export type CloudAccountSnapshot = {
  hasSession: boolean;
  role: MembershipRole | null;
  serverSettings: ReminderSettings | null;
  nextReminderAt: string | null;
  subscriptionActive: boolean;
};

function parseNextReminderAt(
  enabled: boolean,
  rawValue: unknown,
): string | null {
  if (
    !enabled ||
    typeof rawValue !== "string" ||
    Number.isNaN(new Date(rawValue).getTime())
  ) {
    return null;
  }
  return rawValue;
}

export async function fetchCloudAccountSnapshot(
  supabase: SupabaseClient,
): Promise<CloudAccountSnapshot> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    return {
      hasSession: false,
      role: null,
      serverSettings: null,
      nextReminderAt: null,
      subscriptionActive: false,
    };
  }

  const { data, error: membershipError } = await supabase
    .from("members")
    .select("role")
    .maybeSingle();
  if (membershipError) throw membershipError;

  const role: MembershipRole | null =
    data?.role === "owner" || data?.role === "member" ? data.role : null;
  if (!role) {
    return {
      hasSession: true,
      role: null,
      serverSettings: null,
      nextReminderAt: null,
      subscriptionActive: false,
    };
  }

  const { data: preference, error: preferenceError } = await supabase
    .from("reminder_preferences")
    .select(
      "enabled, start_time, end_time, interval_minutes, next_reminder_at",
    )
    .maybeSingle();
  if (preferenceError) throw preferenceError;

  let serverSettings: ReminderSettings | null = null;
  let nextReminderAt: string | null = null;
  if (preference) {
    const parsedSettings = reminderSettingsFromCloud(preference);
    if (!parsedSettings) throw new Error("invalid_reminder_settings");
    serverSettings = parsedSettings;
    nextReminderAt = parseNextReminderAt(
      parsedSettings.enabled,
      preference.next_reminder_at,
    );
  }

  const subscription = await getBrowserPushSubscription();
  if (
    !subscription ||
    !pushSubscriptionUsesVapidKey(
      subscription,
      cloudConfiguration.vapidPublicKey,
    )
  ) {
    return {
      hasSession: true,
      role,
      serverSettings,
      nextReminderAt,
      subscriptionActive: false,
    };
  }

  const { data: serverSubscription, error: subscriptionError } = await supabase
    .from("push_subscriptions")
    .select("disabled_at")
    .eq("endpoint", subscription.endpoint)
    .maybeSingle();
  if (subscriptionError) throw subscriptionError;

  return {
    hasSession: true,
    role,
    serverSettings,
    nextReminderAt,
    subscriptionActive: Boolean(
      serverSubscription && serverSubscription.disabled_at === null,
    ),
  };
}

export async function invokeRedeemInvite(
  supabase: SupabaseClient,
  code: string,
  captchaToken: string,
  language: AppLanguage,
): Promise<MembershipRole> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    const { error: signInError } = await supabase.auth.signInAnonymously({
      options: { captchaToken },
    });
    if (signInError) {
      throw new Error(translate(language, "cloud.identityFailed"));
    }
  }

  const { data, error: redeemError } = await supabase.functions.invoke(
    "redeem-invite",
    { body: { code } },
  );
  if (redeemError) {
    throw new Error(
      await extractFunctionErrorMessage(
        redeemError,
        translate(language, "cloud.redeemFailed"),
        language,
      ),
    );
  }
  const role = data?.membership?.role;
  if (role !== "owner" && role !== "member") {
    throw new Error(translate(language, "cloud.invalidRole"));
  }
  return role;
}

export async function invokeCreateInvite(
  supabase: SupabaseClient,
  language: AppLanguage,
): Promise<GeneratedInvite> {
  const { data, error: inviteError } = await supabase.functions.invoke(
    "create-invite",
    { body: {} },
  );
  if (inviteError) {
    throw new Error(
      await extractFunctionErrorMessage(
        inviteError,
        translate(language, "cloud.createFailed"),
        language,
      ),
    );
  }
  if (
    typeof data?.code !== "string" ||
    typeof data?.expiresAt !== "string"
  ) {
    throw new Error(translate(language, "cloud.invalidInvite"));
  }
  return { code: data.code, expiresAt: data.expiresAt };
}

export async function invokeMembersFunction(
  supabase: SupabaseClient,
  options: { method: "GET" } | { method: "DELETE"; body: { memberId: string } },
  failedKey: TranslationKey,
  language: AppLanguage,
): Promise<{ members?: MemberDevice[] }> {
  const { data, error: membersError } = await supabase.functions.invoke(
    "members",
    options,
  );
  if (membersError) {
    throw new Error(
      await extractFunctionErrorMessage(
        membersError,
        translate(language, failedKey),
        language,
      ),
    );
  }
  return data;
}

export async function invokeSyncReminderSettings(
  supabase: SupabaseClient,
  settings: ReminderSettings,
  language: AppLanguage,
): Promise<{
  serverSettings: ReminderSettings;
  nextReminderAt: string | null;
}> {
  const { data, error: syncError } = await supabase.functions.invoke(
    "sync-reminder-settings",
    { body: reminderSettingsPayload(settings) },
  );
  if (syncError) {
    throw new Error(
      await extractFunctionErrorMessage(
        syncError,
        translate(language, "cloud.syncFailed"),
        language,
      ),
    );
  }
  const parsedSettings = reminderSettingsFromCloud(data?.settings);
  if (!parsedSettings || !isReminderSettingsEqual(parsedSettings, settings)) {
    throw new Error(translate(language, "cloud.syncFailed"));
  }
  return {
    serverSettings: parsedSettings,
    nextReminderAt: parseNextReminderAt(
      parsedSettings.enabled,
      data.settings.next_reminder_at,
    ),
  };
}

export async function invokeRegisterPush(
  supabase: SupabaseClient,
  subscription: PushSubscription,
  language: AppLanguage,
): Promise<void> {
  const { error: registerError } = await supabase.functions.invoke(
    "register-push",
    { body: { subscription: subscription.toJSON(), language } },
  );
  if (registerError) {
    throw new Error(
      await extractFunctionErrorMessage(
        registerError,
        translate(language, "cloud.registerFailed"),
        language,
      ),
    );
  }
}

export async function invokeTestReminder(
  supabase: SupabaseClient,
  endpoint: string,
  language: AppLanguage,
): Promise<void> {
  const { data, error: testError } = await supabase.functions.invoke(
    "test-reminder",
    { body: { endpoint, language } },
  );
  if (testError) {
    throw new Error(
      await extractFunctionErrorMessage(
        testError,
        translate(language, "cloud.testFailed"),
        language,
      ),
    );
  }
  if (data?.sent !== true) {
    throw new Error(translate(language, "cloud.testUnconfirmed"));
  }
}

export async function invokeDeleteCloudIdentity(
  supabase: SupabaseClient,
  language: AppLanguage,
): Promise<void> {
  const { error: disableError } = await supabase.functions.invoke(
    "register-push",
    { method: "DELETE" },
  );
  if (disableError) {
    throw new Error(
      await extractFunctionErrorMessage(
        disableError,
        translate(language, "cloud.serverRemovalFailed"),
        language,
      ),
    );
  }
}
