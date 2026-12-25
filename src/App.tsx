import { useEffect, useReducer, useState, type ReactNode } from "react";
import { computeAquariumStats } from "./aquarium";
import { appReducer } from "./appState";
import { NavAquariumIcon } from "./components/AquariumIllustrations";
import {
  CatDropLogo,
  NavHistoryIcon,
  NavSettingsIcon,
  NavTodayIcon,
} from "./components/BrandIllustrations";
import UpdateDialog from "./components/UpdateDialog";
import {
  createDemoCloudReminders,
  createMaxAquariumDemoState,
  isDevMaxDemo,
} from "./devMaxDemo";
import { useDayRollover } from "./hooks/useDayRollover";
import { I18nProvider, useI18n } from "./i18n";
import PwaStatusBanner from "./PwaStatusBanner";
import type { AppView } from "./types";
import { useCloudReminders } from "./useCloudReminders";
import { usePersistentAppState } from "./usePersistentAppState";
import { usePwaStatus } from "./usePwaStatus";
import AquariumView from "./views/AquariumView";
import HistoryView from "./views/HistoryView";
import OnboardingView from "./views/OnboardingView";
import SettingsView from "./views/SettingsView";
import TodayView from "./views/TodayView";

function AppContent({
  pwa,
  persistentState,
  cloud,
  initialView = "today",
}: {
  pwa: ReturnType<typeof usePwaStatus>;
  persistentState: ReturnType<typeof usePersistentAppState>;
  cloud: ReturnType<typeof useCloudReminders>;
  initialView?: AppView;
}) {
  const { t } = useI18n();
  const { now } = useDayRollover();
  const {
    state,
    dispatch,
    status,
    storageError,
    retryLoad,
    retrySave,
    clearLocalData,
  } = persistentState;
  const [view, setView] = useState<AppView>(initialView);
  const aquariumStats = computeAquariumStats(state.aquarium, now);
  const navigation: Array<{
    id: AppView;
    label: string;
    icon: ReactNode;
    hasDot?: boolean;
  }> = [
    { id: "today", label: t("nav.today"), icon: <NavTodayIcon /> },
    {
      id: "aquarium",
      label: t("nav.aquarium"),
      icon: <NavAquariumIcon />,
      hasDot: aquariumStats.hasNewUnlock,
    },
    { id: "history", label: t("nav.history"), icon: <NavHistoryIcon /> },
    { id: "settings", label: t("nav.settings"), icon: <NavSettingsIcon /> },
  ];

  async function clearAllData() {
    const newlyScheduled = cloud.prepareCloudIdentityRemoval();
    try {
      await clearLocalData();
    } catch (error) {
      if (newlyScheduled) cloud.cancelCloudIdentityRemoval();
      throw error;
    }
    await cloud.removeCloudIdentity();
  }

  useEffect(() => {
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [state.isOnboarded, view]);

  if (status === "loading") {
    return (
      <main className="startup-state" aria-live="polite">
        <CatDropLogo size="lg" className="startup-cat-drop" />
        <p>{t("startup.loading")}</p>
      </main>
    );
  }

  if (status === "load-error") {
    return (
      <main className="startup-state startup-error">
        <span className="startup-icon" aria-hidden="true">
          !
        </span>
        <h1>{t("startup.errorTitle")}</h1>
        <p>{storageError}</p>
        {pwa.needRefresh ? (
          <button
            className="primary-button"
            type="button"
            onClick={() => void pwa.applyUpdate()}
          >
            {t("pwa.updateNow")}
          </button>
        ) : (
          <button
            className="primary-button"
            type="button"
            onClick={retryLoad}
          >
            {t("startup.retry")}
          </button>
        )}
      </main>
    );
  }

  if (!state.isOnboarded || !state.profile) {
    return (
      <OnboardingView
        cloudCleanupPending={cloud.cloudCleanupPending}
        onComplete={(profile, container) =>
          dispatch({ type: "completeSetup", profile, container })
        }
      />
    );
  }

  return (
    <div className="app-frame">
      <PwaStatusBanner
        storageError={storageError}
        retrySave={retrySave}
        isOnline={pwa.isOnline}
        showInstallPrompt={state.isOnboarded && pwa.showInstallPrompt}
        install={pwa.install}
        dismissInstallPrompt={pwa.dismissInstallPrompt}
        offlineReady={pwa.offlineReady}
        dismissOfflineReady={pwa.dismissOfflineReady}
      />
      <main className="app-content">
        {view === "today" ? (
          <TodayView
            state={state}
            dispatch={dispatch}
            now={now}
            onOpenAquarium={() => setView("aquarium")}
          />
        ) : null}
        {view === "aquarium" ? (
          <AquariumView state={state} dispatch={dispatch} now={now} />
        ) : null}
        {view === "history" ? (
          <HistoryView state={state} dispatch={dispatch} now={now} />
        ) : null}
        {view === "settings" ? (
          <SettingsView
            state={state}
            dispatch={dispatch}
            onClearData={clearAllData}
            pwa={pwa}
            cloud={cloud}
          />
        ) : null}
      </main>

      <nav className="bottom-nav" aria-label={t("nav.aria")}>
        {navigation.map((item) => (
          <button
            aria-current={view === item.id ? "page" : undefined}
            className={view === item.id ? "active" : ""}
            key={item.id}
            onClick={() => setView(item.id)}
            type="button"
          >
            <span className="nav-icon-wrap" aria-hidden="true">
              {item.icon}
              {item.hasDot ? <i className="nav-dot" /> : null}
            </span>
            {item.label}
          </button>
        ))}
      </nav>

      {/* Updating reloads the page, so an unsaved change must be retried first. */}
      {pwa.needRefresh && !storageError ? (
        <UpdateDialog applyUpdate={pwa.applyUpdate} />
      ) : null}
    </div>
  );
}

function RealApp() {
  const pwa = usePwaStatus();
  const persistentState = usePersistentAppState();
  const cloud = useCloudReminders({
    isInstalled: pwa.isInstalled,
    isOnline: pwa.isOnline,
    language: persistentState.state.language,
  });

  return (
    <I18nProvider language={persistentState.state.language}>
      <AppContent
        pwa={pwa}
        persistentState={persistentState}
        cloud={cloud}
      />
    </I18nProvider>
  );
}

function DevMaxDemoApp() {
  const pwa = usePwaStatus();
  const [state, dispatch] = useReducer(
    appReducer,
    undefined,
    createMaxAquariumDemoState,
  );
  const [cloud] = useState(createDemoCloudReminders);
  const demoPersistentState: ReturnType<typeof usePersistentAppState> = {
    state,
    dispatch,
    status: "ready",
    storageError: null,
    retryLoad: () => undefined,
    retrySave: () => undefined,
    clearLocalData: async () => {
      dispatch({ type: "reset" });
    },
  };

  return (
    <I18nProvider language={state.language}>
      <AppContent
        pwa={pwa}
        persistentState={demoPersistentState}
        cloud={cloud}
        initialView="aquarium"
      />
    </I18nProvider>
  );
}

function App() {
  if (import.meta.env.DEV && isDevMaxDemo()) {
    return <DevMaxDemoApp />;
  }
  return <RealApp />;
}

export default App;
