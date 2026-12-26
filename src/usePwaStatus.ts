import { useCallback, useEffect, useMemo, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { isIosDevice } from "./utils/platform";
import { safeStorageGet, safeStorageSet } from "./utils/storage";

const INSTALL_PROMPT_DISMISSED_KEY =
  "drink-water:pwa-install-prompt-dismissed";

export type InstallMode = "native" | "ios-safari" | "ios-other" | "none";
export type InstallResult = "accepted" | "dismissed" | "unavailable";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

type NavigatorWithStandalone = Navigator & { standalone?: boolean };

export type PwaStatus = {
  canInstall: boolean;
  installMode: InstallMode;
  isInstalled: boolean;
  isOnline: boolean;
  showInstallPrompt: boolean;
  install: () => Promise<InstallResult>;
  dismissInstallPrompt: () => void;
  offlineReady: boolean;
  dismissOfflineReady: () => void;
  needRefresh: boolean;
  applyUpdate: () => Promise<void>;
};

function readInstallPromptDismissed(): boolean {
  return safeStorageGet(INSTALL_PROMPT_DISMISSED_KEY) === "true";
}

function rememberInstallPromptDismissed() {
  safeStorageSet(INSTALL_PROMPT_DISMISSED_KEY, "true");
}

export function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  return (
    window.matchMedia?.("(display-mode: standalone)").matches === true ||
    (navigator as NavigatorWithStandalone).standalone === true
  );
}

export function detectIosInstallMode(): Exclude<InstallMode, "native"> {
  if (typeof navigator === "undefined" || !isIosDevice()) return "none";

  const userAgent = navigator.userAgent;
  const isSafari =
    /Safari/i.test(userAgent) &&
    !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(userAgent);
  return isSafari ? "ios-safari" : "ios-other";
}

export function usePwaStatus(): PwaStatus {
  const [installEvent, setInstallEvent] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(isStandaloneDisplay);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true,
  );
  const [installPromptDismissed, setInstallPromptDismissed] = useState(
    readInstallPromptDismissed,
  );
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    const displayMode = window.matchMedia?.("(display-mode: standalone)");
    const syncInstalledState = () => setIsInstalled(isStandaloneDisplay());
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      rememberInstallPromptDismissed();
      setInstallPromptDismissed(true);
      setInstallEvent(null);
      setIsInstalled(true);
    };
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    displayMode?.addEventListener?.("change", syncInstalledState);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleInstalled);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      displayMode?.removeEventListener?.("change", syncInstalledState);
    };
  }, []);

  useEffect(() => {
    if (!offlineReady) return;
    const timer = window.setTimeout(() => setOfflineReady(false), 5_000);
    return () => window.clearTimeout(timer);
  }, [offlineReady, setOfflineReady]);

  const fallbackInstallMode = useMemo(detectIosInstallMode, []);
  const installMode: InstallMode = installEvent
    ? "native"
    : fallbackInstallMode;
  const canInstall = !isInstalled && installMode !== "none";

  const dismissInstallPrompt = useCallback(() => {
    rememberInstallPromptDismissed();
    setInstallPromptDismissed(true);
  }, []);

  const install = useCallback(async (): Promise<InstallResult> => {
    if (!installEvent || isInstalled) return "unavailable";

    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    setInstallEvent(null);
    rememberInstallPromptDismissed();
    setInstallPromptDismissed(true);
    if (choice.outcome === "accepted") setIsInstalled(true);
    return choice.outcome;
  }, [installEvent, isInstalled]);

  const applyUpdate = useCallback(async () => {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (!registration?.waiting) {
      // Another window already switched to the new version, so only this page
      // is old. Without this the dialog, which cannot be closed, would hang.
      window.location.reload();
      return;
    }
    // The plugin does not reload a page that had no service worker when it
    // first opened, so reload here once the new version takes over.
    const handleControllerChange = () => window.location.reload();
    navigator.serviceWorker?.addEventListener(
      "controllerchange",
      handleControllerChange,
      { once: true },
    );
    try {
      await updateServiceWorker(true);
    } catch (error) {
      navigator.serviceWorker?.removeEventListener(
        "controllerchange",
        handleControllerChange,
      );
      throw error;
    }
  }, [updateServiceWorker]);

  return {
    canInstall,
    installMode,
    isInstalled,
    isOnline,
    showInstallPrompt:
      canInstall && installMode === "native" && !installPromptDismissed,
    install,
    dismissInstallPrompt,
    offlineReady,
    dismissOfflineReady: () => setOfflineReady(false),
    needRefresh,
    applyUpdate,
  };
}
