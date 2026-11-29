import { useCallback, useEffect, useRef, useState, type Dispatch } from "react";
import { appReducer, initialState } from "./appState";
import {
  clearAppSnapshot,
  commitAppActions,
  loadAppSnapshot,
  type AppSnapshot,
  type PersistentAction,
} from "./indexedDb";
import type { AppAction, AppState } from "./types";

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
const CHANNEL_NAME = "drink-water:app-state";

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function usePersistentAppState(): PersistentAppState {
  const [state, setState] = useState(initialState);
  const [status, setStatus] = useState<PersistenceStatus>("loading");
  const [storageError, setStorageError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const confirmedRef = useRef<AppSnapshot | null>(null);
  const pendingRef = useRef<PendingAction[]>([]);
  const nextIdRef = useRef(0);
  const writeTaskRef = useRef<Promise<void> | null>(null);
  const stoppedRef = useRef(false);
  const clearingRef = useRef(false);
  const mountedRef = useRef(false);
  const channelRef = useRef<BroadcastChannel | null>(null);

  const showState = useCallback(() => {
    if (!mountedRef.current) return;
    setState(pendingRef.current.reduce(
      (current, entry) => appReducer(current, entry.action),
      confirmedRef.current?.state ?? initialState,
    ));
  }, []);

  const acceptSnapshot = useCallback((snapshot: AppSnapshot) => {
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
      if (mountedRef.current) setStorageError(null);
    }
    confirmedRef.current = snapshot;
    showState();
  }, [showState]);

  const publish = useCallback((snapshot: AppSnapshot) => {
    try {
      channelRef.current?.postMessage({ revision: snapshot.revision });
    } catch {
      // Persistence is already committed. Focus/visibility refresh is fallback.
    }
  }, []);

  const flush = useCallback(function flushQueue() {
    if (writeTaskRef.current || clearingRef.current || stoppedRef.current || !confirmedRef.current || !pendingRef.current.length) return;
    const run = async () => {
      while (pendingRef.current.length && !clearingRef.current && !stoppedRef.current) {
        const batch = [...pendingRef.current];
        const resetId = confirmedRef.current!.resetId;
        try {
          const snapshot = await commitAppActions(batch.map(({ action }) => action), resetId);
          const savedIds = new Set(batch.map(({ id }) => id));
          pendingRef.current = pendingRef.current.filter(({ id }) => !savedIds.has(id));
          acceptSnapshot(snapshot);
          if (mountedRef.current) setStorageError(null);
          publish(snapshot);
        } catch (error) {
          if (confirmedRef.current?.resetId !== resetId) continue;
          stoppedRef.current = true;
          if (mountedRef.current) setStorageError(errorMessage(error, "無法保存本機資料"));
        }
      }
    };
    writeTaskRef.current = run().finally(() => {
      writeTaskRef.current = null;
      flushQueue();
    });
  }, [acceptSnapshot, publish]);

  useEffect(() => {
    let cancelled = false;
    mountedRef.current = true;
    setStatus("loading");
    setStorageError(null);
    loadAppSnapshot().then((snapshot) => {
      if (cancelled) return;
      acceptSnapshot(snapshot);
      setStatus("ready");
    }).catch((error: unknown) => {
      if (cancelled) return;
      setStorageError(errorMessage(error, "無法讀取本機資料"));
      setStatus("load-error");
    });
    return () => { cancelled = true; mountedRef.current = false; };
  }, [acceptSnapshot, loadAttempt]);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      if (!confirmedRef.current) return;
      void loadAppSnapshot().then((snapshot) => {
        if (cancelled) return;
        acceptSnapshot(snapshot);
        if (!pendingRef.current.length) setStorageError(null);
      }).catch((error: unknown) => {
        if (!cancelled) setStorageError(errorMessage(error, "無法讀取本機資料"));
      });
    };
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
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
      pendingRef.current = [];
      stoppedRef.current = false;
      acceptSnapshot(snapshot);
      if (mountedRef.current) setStorageError(null);
      publish(snapshot);
    } catch (error) {
      const message = errorMessage(error, "無法清除本機資料");
      if (mountedRef.current) setStorageError(message);
      throw new Error(message);
    } finally {
      clearingRef.current = false;
    }
  }, [acceptSnapshot, publish]);

  const dispatch = useCallback((action: AppAction) => {
    // Hydration only comes from the database, never from a stale UI snapshot.
    if (action.type === "hydrate" || clearingRef.current || !confirmedRef.current) return;
    if (action.type === "reset") {
      void clearLocalData().catch(() => undefined);
      return;
    }
    pendingRef.current.push({ id: ++nextIdRef.current, action });
    showState();
    flush();
  }, [clearLocalData, flush, showState]);

  return {
    state, dispatch, status, storageError,
    retryLoad: () => setLoadAttempt((attempt) => attempt + 1),
    retrySave: () => { stoppedRef.current = false; flush(); },
    clearLocalData,
  };
}
