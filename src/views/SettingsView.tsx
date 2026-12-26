import { useState, type Dispatch } from "react";
import { getDailyGoal } from "../appState";
import type { CloudReminders } from "../cloudTypes";
import {
  DataBoxIcon,
  LanguageIcon,
  SettingsCatBanner,
} from "../components/BrandIllustrations";
import CloudReminderCard, { OwnerInviteCard } from "../components/reminders";
import {
  ClearDataDialog,
  ContainerDialog,
  ContainersCard,
  ProfileSettingsCard,
  PwaInstallCard,
} from "../components/settings";
import { languageOptions, useI18n } from "../i18n";
import MemberDevicesCard from "../MemberDevicesCard";
import type { AppAction, AppState, Container } from "../types";
import type { PwaStatus } from "../usePwaStatus";

export { PwaInstallCard };

type SettingsViewProps = {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  onClearData: () => Promise<void>;
  pwa: Pick<
    PwaStatus,
    "canInstall" | "installMode" | "install" | "isInstalled"
  >;
  cloud: CloudReminders;
};

export default function SettingsView({
  state,
  dispatch,
  onClearData,
  pwa,
  cloud,
}: SettingsViewProps) {
  const { t } = useI18n();
  const profile = state.profile!;
  const [containerDialog, setContainerDialog] = useState<
    Container | "new" | null
  >(null);
  const [showClearDialog, setShowClearDialog] = useState(false);

  return (
    <div className="view-shell settings-view">
      <header className="app-header">
        <div>
          <p className="overline">{t("settings.eyebrow")}</p>
          <h1>{t("settings.heading")}</h1>
        </div>
      </header>

      <SettingsCatBanner
        title={t("settings.catCompanionTitle")}
        body={t("settings.catCompanionBody", {
          amount: getDailyGoal(profile),
        })}
      />

      <CloudReminderCard
        settings={state.reminderSettings}
        dispatch={dispatch}
        cloud={cloud}
        pwa={pwa}
      />

      <ContainersCard
        containers={state.containers}
        onAdd={() => setContainerDialog("new")}
        onEdit={(container) => setContainerDialog(container)}
      />

      <section
        className="settings-card language-card"
        aria-labelledby="language-title"
      >
        <div className="settings-heading">
          <span className="settings-icon" aria-hidden="true">
            <LanguageIcon />
          </span>
          <div>
            <h2 id="language-title">{t("settings.languageTitle")}</h2>
            <p>{t("settings.languageDescription")}</p>
          </div>
        </div>
        <div
          className="segmented-control settings-segment language-options"
          aria-label={t("settings.languageAria")}
        >
          {languageOptions.map((option) => (
            <label
              className={state.language === option.value ? "selected" : ""}
              key={option.value}
            >
              <input
                type="radio"
                name="app-language"
                checked={state.language === option.value}
                onChange={() =>
                  dispatch({ type: "setLanguage", language: option.value })
                }
              />
              {option.label}
            </label>
          ))}
        </div>
      </section>

      <PwaInstallCard {...pwa} />

      <ProfileSettingsCard
        profile={profile}
        records={state.records}
        dispatch={dispatch}
      />

      <OwnerInviteCard cloud={cloud} />
      <MemberDevicesCard cloud={cloud} />

      <section
        className="settings-card data-card"
        aria-labelledby="local-data-title"
      >
        <div className="settings-heading">
          <span className="settings-icon" aria-hidden="true">
            <DataBoxIcon />
          </span>
          <div>
            <h2 id="local-data-title">{t("settings.localDataTitle")}</h2>
            <p>{t("settings.localDataDescription")}</p>
          </div>
        </div>
        <p className="data-note">{t("settings.localDataNote")}</p>
        <button
          className="clear-data-button"
          type="button"
          onClick={() => setShowClearDialog(true)}
        >
          {t("settings.clearData")}
        </button>
      </section>

      {containerDialog ? (
        <ContainerDialog
          container={containerDialog === "new" ? null : containerDialog}
          canDelete={state.containers.length > 1}
          dispatch={dispatch}
          onClose={() => setContainerDialog(null)}
        />
      ) : null}

      {showClearDialog ? (
        <ClearDataDialog
          onConfirm={onClearData}
          onClose={() => setShowClearDialog(false)}
        />
      ) : null}
    </div>
  );
}
