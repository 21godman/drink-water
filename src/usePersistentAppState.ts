import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
} from "react";
import { appReducer, initialState } from "./appState";
import { translate, type TranslationKey } from "./i18n";
import {
  clearAppSnapshot,
  commitAppActions,
  loadAppSnapshot,
  StorageError,
  type AppSnapshot,
  type PersistentAction,
  type StorageErrorCode,
} from "./indexedDb";
import type { AppAction, AppLanguage, AppState } from "./types";
import {
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from "./utils/storage";
import { isAppLanguage } from "./utils/validation";

export type PersistenceStatus = "loading" | "ready" | "load-error";
export type PersistentAppState = {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  status: PersistenceStatus;
  storageError: string | null;
  retryLoad: () => void;
  retrySave: () => void;
  clearLocalData: () => Promise<void>;
};

type PendingAction = { id: number; action: PersistentAction };
type StorageErrorDetail =
  | { kind: "code"; code: StorageErrorCode }
  | { kind: "message"; message: string };

const CHANNEL_NAME = "drink-water:app-state";
export const LANGUAGE_CACHE_KEY = "drink-water:language";

const STORAGE_ERROR_KEYS: Record<StorageErrorCode, TranslationKey> = {
  open_failed: "storage.openFailed",
  upgrade_blocked: "storage.upgradeBlocked",
  invalid_format: "storage.invalidFormat",
  save_failed: "storage.saveFailed",
  load_failed: "storage.loadFailed",
  clear_failed: "storage.clearFailed",
};

function readCachedLanguage(): AppLanguage {
  const cached = safeStorageGet(LANGUAGE_CACHE_KEY);
  return isAppLanguage(cached) ? cached : initialState.language;
}

function writeCachedLanguage(language: AppLanguage): void {
  safeStorageSet(LANGUAGE_CACHE_KEY, language);
}

function clearCachedLanguage(): void {
  safeStorageRemove(LANGUAGE_CACHE_KEY);
}

function toStorageError(
  error: unknown,
  fallbackCode: StorageErrorCode,
): StorageErrorDetail {
  if (error instanceof StorageError) {
    return { kind: "code", code: error.code };
  }
  if (error instanceof Error && error.message) {
    return { kind: "message", message: error.message };
  }
  return { kind: "code", code: fallbackCode };
}

function formatStorageError(
  language: AppLanguage,
  detail: StorageErrorDetail,
): string {
  return detail.kind === "code"
    ? translate(language, STORAGE_ERROR_KEYS[detail.code])
    : detail.message;
}

export function usePersistentAppState(): PersistentAppState {
  const [state, setState] = useState<AppState>(() => ({
    ...initialState,
    language: readCachedLanguage(),
  }));
  const [status, setStatus] = useState<PersistenceStatus>("loading");
  const [storageErrorDetail, setStorageErrorDetail] =
    useState<StorageErrorDetail | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const languageRef = useRef<AppLanguage>(state.language);
  languageRef.current = state.language;
  const confirmedRef = useRef<AppSnapshot | null>(null);
  const pendingRef = useRef<PendingAction[]>([]);
  const nextIdRef = useRef(0);
  const refreshSeqRef = useRef(0);
  const writeTaskRef = useRef<Promise<void> | null>(null);
  const stoppedRef = useRef(false);
  const clearingRef = useRef(false);
  const mountedRef = useRef(false);
  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const showState = useCallback(() => {
    if (!mountedRef.current) return;
    setState(
      pendingRef.current.reduce(
        (current, entry) => appReducer(current, entry.action),
        confirmedRef.current?.state ?? initialState,
      ),
    );
  }, []);

  const acceptSnapshot = useCallback(
    (snapshot: AppSnapshot) => {
      const confirmed = confirmedRef.current;
      if (confirmed && snapshot.revision < confirmed.revision) {
        // An older write may just have acknowledged pending operations. Repaint
        // from the newer confirmed snapshot after removing those operations.
        showState();
        return;
      }
      if (confirmed && confirmed.resetId !== snapshot.resetId) {
        pendingRef.current = [];
        stoppedRef.current = false;
        if (mountedRef.current) setStorageErrorDetail(null);
        if (snapshot.state === null) clearCachedLanguage();
      }
      if (snapshot.state !== null) {
        writeCachedLanguage(snapshot.state.language);
      }
      confirmedRef.current = snapshot;
      showState();
    },
    [showState],
  );

  const publish = useCallback((snapshot: AppSnapshot) => {
    try {
      channelRef.current?.postMessage({ revision: snapshot.revision });
    } catch {
      // Persistence is already committed. Focus/visibility refresh is fallback.
    }
  }, []);

  const flush = useCallback(
    function flushQueue() {
      if (
        writeTaskRef.current ||
        clearingRef.current ||
        stoppedRef.current ||
        !confirmedRef.current ||
        !pendingRef.current.length
      ) {
        return;
      }
      const run = async () => {
        while (
          pendingRef.current.length &&
          !clearingRef.current &&
          !stoppedRef.current
        ) {
          const batch = [...pendingRef.current];
          const resetId = confirmedRef.current!.resetId;
          try {
            const snapshot = await commitAppActions(
              batch.map(({ action }) => action),
              resetId,
            );
            const savedIds = new Set(batch.map(({ id }) => id));
            pendingRef.current = pendingRef.current.filter(
              ({ id }) => !savedIds.has(id),
            );
            acceptSnapshot(snapshot);
            if (mountedRef.current) setStorageErrorDetail(null);
            publish(snapshot);
          } catch (error) {
            if (confirmedRef.current?.resetId !== resetId) continue;
            stoppedRef.current = true;
            if (mountedRef.current) {
              setStorageErrorDetail(toStorageError(error, "save_failed"));
            }
          }
        }
      };
      writeTaskRef.current = run().finally(() => {
        writeTaskRef.current = null;
        flushQueue();
      });
    },
    [acceptSnapshot, publish],
  );

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setStorageErrorDetail(null);
    loadAppSnapshot()
      .then((snapshot) => {
        if (cancelled) return;
        acceptSnapshot(snapshot);
        setStatus("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setStorageErrorDetail(toStorageError(error, "load_failed"));
        setStatus("load-error");
      });
    return () => {
      cancelled = true;
    };
  }, [acceptSnapshot, loadAttempt]);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      if (!confirmedRef.current) return;
      const seq = ++refreshSeqRef.current;
      void loadAppSnapshot()
        .then((snapshot) => {
          if (cancelled) return;
          acceptSnapshot(snapshot);
          if (seq === refreshSeqRef.current && !pendingRef.current.length) {
            setStorageErrorDetail(null);
          }
        })
        .catch((error: unknown) => {
          if (!cancelled && seq === refreshSeqRef.current) {
            setStorageErrorDetail(toStorageError(error, "load_failed"));
          }
        });
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = refresh;
        channelRef.current = channel;
      }
    } catch {
      // Writes remain atomic even when cross-tab messaging is unavailable.
    }
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
      channel?.close();
      channelRef.current = null;
    };
  }, [acceptSnapshot]);

  const clearLocalData = useCallback(async () => {
    if (clearingRef.current) return;
    clearingRef.current = true;
    try {
      await writeTaskRef.current;
      const snapshot = await clearAppSnapshot();
      clearCachedLanguage();
      pendingRef.current = [];
      stoppedRef.current = false;
      acceptSnapshot(snapshot);
      if (mountedRef.current) setStorageErrorDetail(null);
      publish(snapshot);
    } catch (error) {
      const detail = toStorageError(error, "clear_failed");
      if (mountedRef.current) setStorageErrorDetail(detail);
      throw new Error(formatStorageError(languageRef.current, detail));
    } finally {
      clearingRef.current = false;
    }
  }, [acceptSnapshot, publish]);

  const dispatch = useCallback(
    (action: AppAction) => {
      // Hydration only comes from the database, never from a stale UI snapshot.
      if (
        action.type === "hydrate" ||
        clearingRef.current ||
        !confirmedRef.current
      ) {
        return;
      }
      if (action.type === "reset") {
        void clearLocalData().catch(() => undefined);
        return;
      }
      if (action.type === "setLanguage") {
        writeCachedLanguage(action.language);
      }
      pendingRef.current.push({ id: ++nextIdRef.current, action });
      showState();
      flush();
    },
    [clearLocalData, flush, showState],
  );

  const storageError = useMemo(
    () =>
      storageErrorDetail
        ? formatStorageError(state.language, storageErrorDetail)
        : null,
    [state.language, storageErrorDetail],
  );

  return {
    state,
    dispatch,
    status,
    storageError,
    retryLoad: () => setLoadAttempt((attempt) => attempt + 1),
    retrySave: () => {
      stoppedRef.current = false;
      flush();
    },
    clearLocalData,
  };
}
