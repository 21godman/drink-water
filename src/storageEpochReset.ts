import { clearAppSnapshot } from "./indexedDb";
import { cloudConfiguration } from "./supabaseClient";

export const STORAGE_EPOCH_KEY = "drink-water:storage-epoch";
export const CURRENT_STORAGE_EPOCH = "2";
const PUSH_CLEANUP_TIMEOUT_MS = 1500;

export type StorageEpochResetOptions = {
  storage?: Storage | null;
  supabaseUrl?: string;
  clearLocalSnapshot?: () => Promise<unknown>;
  unsubscribePush?: () => Promise<void>;
};

export type StorageEpochResetResult = {
  didReset: boolean;
};

function getDefaultStorage(): Storage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

function supabaseAuthKeyPrefix(supabaseUrl: string): string | null {
  const trimmed = supabaseUrl.trim();
  if (!trimmed) return null;
  try {
    const hostname = new URL(trimmed).hostname;
    const projectRef = hostname.split(".")[0];
    return projectRef ? `sb-${projectRef}-auth-token` : null;
  } catch {
    return null;
  }
}

function removeLegacyLocalStorageKeys(storage: Storage, supabaseUrl: string): void {
  const authPrefix = supabaseAuthKeyPrefix(supabaseUrl);
  const keysToRemove: string[] = [];

  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key) continue;
    if (
      key.startsWith("drink-water:") ||
      (authPrefix !== null && key.startsWith(authPrefix))
    ) {
      keysToRemove.push(key);
    }
  }

  for (const key of keysToRemove) {
    storage.removeItem(key);
  }
}

async function unsubscribeAppPushSubscriptions(): Promise<void> {
  if (
    typeof navigator === "undefined" ||
    !("serviceWorker" in navigator) ||
    typeof navigator.serviceWorker.getRegistrations !== "function"
  ) {
    return;
  }

  const cleanup = (async () => {
    const registrations = await navigator.serviceWorker.getRegistrations();
    const appBaseUrl =
      typeof window !== "undefined"
        ? new URL(import.meta.env.BASE_URL || "/", window.location.origin).href
        : null;

    await Promise.allSettled(
      registrations.map(async (registration) => {
        if (appBaseUrl && !registration.scope.startsWith(appBaseUrl)) {
          return;
        }
        const subscription = await registration.pushManager?.getSubscription();
        if (subscription) {
          await subscription.unsubscribe();
        }
      }),
    );
  })();

  await Promise.race([
    cleanup,
    new Promise<void>((resolve) => {
      setTimeout(resolve, PUSH_CLEANUP_TIMEOUT_MS);
    }),
  ]);
}

export async function resetLegacyStorageIfNeeded(
  options: StorageEpochResetOptions = {},
): Promise<StorageEpochResetResult> {
  const storage =
    options.storage !== undefined ? options.storage : getDefaultStorage();
  if (!storage) return { didReset: false };

  let currentEpoch: string | null;
  try {
    currentEpoch = storage.getItem(STORAGE_EPOCH_KEY);
  } catch {
    return { didReset: false };
  }

  if (currentEpoch === CURRENT_STORAGE_EPOCH) {
    return { didReset: false };
  }

  const clearLocalSnapshot = options.clearLocalSnapshot ?? clearAppSnapshot;
  try {
    await clearLocalSnapshot();
  } catch {
    return { didReset: false };
  }

  const unsubscribePush =
    options.unsubscribePush ?? unsubscribeAppPushSubscriptions;
  try {
    await unsubscribePush();
  } catch {
    // Best-effort browser push cleanup; server-side recovery already revokes old subscriptions.
  }

  try {
    const supabaseUrl = options.supabaseUrl ?? cloudConfiguration.supabaseUrl;
    removeLegacyLocalStorageKeys(storage, supabaseUrl);
    storage.setItem(STORAGE_EPOCH_KEY, CURRENT_STORAGE_EPOCH);
  } catch {
    return { didReset: false };
  }

  return { didReset: true };
}
