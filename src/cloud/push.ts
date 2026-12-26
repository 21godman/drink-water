import {
  pushSubscriptionUsesVapidKey,
  supportsWebPush,
  urlBase64ToUint8Array,
} from "../cloudUtils";
import { translate } from "../i18n";
import type { AppLanguage } from "../types";
import { isIosDevice } from "../utils/platform";

export async function getBrowserPushSubscription(): Promise<PushSubscription | null> {
  if (!supportsWebPush()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

export async function unsubscribeBrowserPush(): Promise<boolean> {
  try {
    const subscription = await getBrowserPushSubscription();
    return !subscription || (await subscription.unsubscribe());
  } catch {
    return false;
  }
}

export async function ensureBrowserPushSubscription({
  isInstalled,
  vapidPublicKey,
  language,
  onPermissionChange,
}: {
  isInstalled: boolean;
  vapidPublicKey: string;
  language: AppLanguage;
  onPermissionChange: (permission: NotificationPermission) => void;
}): Promise<PushSubscription> {
  if (!supportsWebPush()) {
    throw new Error(translate(language, "cloud.unsupported"));
  }
  if (isIosDevice() && !isInstalled) {
    throw new Error(translate(language, "cloud.installFirst"));
  }

  let permission = Notification.permission;
  if (permission === "default") {
    permission = await Notification.requestPermission();
  }
  onPermissionChange(permission);
  if (permission !== "granted") {
    throw new Error(
      translate(
        language,
        permission === "denied"
          ? "cloud.permissionDenied"
          : "cloud.permissionRequired",
      ),
    );
  }

  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) {
    throw new Error(translate(language, "cloud.workerNotReady"));
  }

  let existing = await registration.pushManager.getSubscription();
  if (existing && !pushSubscriptionUsesVapidKey(existing, vapidPublicKey)) {
    const removed = await existing.unsubscribe();
    if (!removed) {
      throw new Error(translate(language, "cloud.keyUpdateFailed"));
    }
    existing = null;
  }

  return (
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    }))
  );
}
