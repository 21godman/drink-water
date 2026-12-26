import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type FormEvent,
} from "react";
import type { CloudReminders } from "../../cloudTypes";
import { isCompleteInviteCode, normalizeInviteCode } from "../../cloudUtils";
import { translate, useI18n } from "../../i18n";
import { cloudConfiguration } from "../../supabaseClient";
import TurnstileWidget from "../../TurnstileWidget";
import type { AppAction, AppLanguage, ReminderSettings } from "../../types";
import type { PwaStatus } from "../../usePwaStatus";
import { getDeviceTimeZone } from "../../utils/platform";
import {
  isHalfHourScheduleValid,
  isReminderSettingsEqual,
} from "../../utils/validation";
import { ReminderBellIcon } from "../BrandIllustrations";
import LocalReminderCard from "./LocalReminderCard";
import ReminderFields from "./ReminderFields";

export type CloudReminderCardProps = {
  settings: ReminderSettings;
  dispatch: Dispatch<AppAction>;
  cloud: CloudReminders;
  pwa: Pick<
    PwaStatus,
    "canInstall" | "installMode" | "install" | "isInstalled"
  >;
};

function nextReminderLabel(
  enabled: boolean,
  nextReminderAt: string | null,
  language: AppLanguage,
  locale: string,
): string {
  if (nextReminderAt) {
    const nextReminder = new Date(nextReminderAt);
    if (Number.isNaN(nextReminder.getTime())) {
      return translate(language, "reminder.reloadingTime");
    }
    return nextReminder.toLocaleString(locale, {
      month: "numeric",
      day: "numeric",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  return enabled
    ? translate(language, "reminder.waitingSchedule")
    : translate(language, "reminder.offStatus");
}

export default function CloudReminderCard({
  settings,
  dispatch,
  cloud,
  pwa,
}: CloudReminderCardProps) {
  const { language, locale, t } = useI18n();
  const [draft, setDraft] = useState(settings);
  const [inviteCode, setInviteCode] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);
  const confirmedSettings = cloud.serverSettings ?? settings;

  useEffect(() => setDraft(confirmedSettings), [confirmedSettings]);

  useEffect(() => {
    if (!cloud.serverSettings) return;
    if (isReminderSettingsEqual(cloud.serverSettings, settings)) {
      return;
    }
    dispatch({
      type: "updateReminderSettings",
      settings: cloud.serverSettings,
    });
  }, [cloud.serverSettings, dispatch, settings]);

  const handleCaptchaToken = useCallback((token: string) => {
    setCaptchaToken(token);
  }, []);
  const handleCaptchaError = useCallback((nextMessage: string) => {
    setMessage(nextMessage);
    setMessageIsError(true);
  }, []);

  if (!cloud.configured) {
    return <LocalReminderCard settings={settings} dispatch={dispatch} />;
  }

  async function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isCompleteInviteCode(inviteCode)) {
      setMessage(t("reminder.inviteIncomplete"));
      setMessageIsError(true);
      return;
    }
    setMessage("");
    setMessageIsError(false);
    try {
      await cloud.redeemInvite(inviteCode, captchaToken);
      setMessage(t("reminder.joined"));
      setInviteCode("");
      setCaptchaToken("");
    } catch {
      // The cloud hook exposes a stable reader-facing error below.
    }
  }

  async function enable() {
    setMessage("");
    setMessageIsError(false);
    try {
      await cloud.enableReminders({ ...draft, enabled: true });
      dispatch({
        type: "updateReminderSettings",
        settings: { ...draft, enabled: true },
      });
      setMessage(t("reminder.systemEnabled"));
    } catch {
      // The cloud hook exposes a stable reader-facing error below.
    }
  }

  async function disable() {
    setMessage("");
    setMessageIsError(false);
    try {
      await cloud.disableReminders({ ...draft, enabled: false });
      dispatch({
        type: "updateReminderSettings",
        settings: { ...draft, enabled: false },
      });
      setMessage(t("reminder.systemDisabled"));
    } catch {
      // The cloud hook exposes a stable reader-facing error below.
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isHalfHourScheduleValid(draft)) {
      setMessage(t("reminder.invalidSchedule"));
      setMessageIsError(true);
      return;
    }
    setMessage("");
    setMessageIsError(false);
    try {
      await cloud.saveReminderSettings(draft);
      dispatch({ type: "updateReminderSettings", settings: draft });
      setMessage(t("reminder.synced"));
    } catch {
      // The cloud hook exposes a stable reader-facing error below.
    }
  }

  async function testReminder() {
    setMessage("");
    setMessageIsError(false);
    try {
      await cloud.testReminder();
      setMessage(t("reminder.testSent"));
    } catch {
      // The cloud hook exposes a stable reader-facing error below.
    }
  }

  const displayedError = cloud.error ?? (messageIsError ? message : "");
  const installedRequired =
    !pwa.isInstalled &&
    (pwa.installMode === "ios-safari" || pwa.installMode === "ios-other");

  return (
    <section
      className="settings-card reminder-card"
      aria-labelledby="reminder-title"
    >
      <div className="settings-heading">
        <span className="settings-icon" aria-hidden="true">
          <ReminderBellIcon />
        </span>
        <div>
          <h2 id="reminder-title">{t("reminder.title")}</h2>
          <p>
            {cloud.loading
              ? t("reminder.checkingIdentity")
              : cloud.membershipRole
                ? t(
                    cloud.membershipRole === "owner"
                      ? "reminder.ownerDevice"
                      : "reminder.memberDevice",
                  )
                : t("reminder.inviteRequired")}
          </p>
        </div>
        {cloud.membershipRole && cloud.subscriptionActive ? (
          <label className="switch">
            <input
              aria-label={t("reminder.toggleAria")}
              type="checkbox"
              checked={confirmedSettings.enabled}
              disabled={cloud.busy}
              onChange={() =>
                void (confirmedSettings.enabled ? disable() : enable())
              }
            />
            <span aria-hidden="true" />
          </label>
        ) : null}
      </div>

      {!cloud.loading ? (
        <span
          className={`cloud-status-pill${
            cloud.membershipRole &&
            cloud.subscriptionActive &&
            confirmedSettings.enabled
              ? " active"
              : cloud.membershipRole
                ? " warning"
                : ""
          }`}
        >
          {!cloud.membershipRole
            ? t("reminder.inviteRequired")
            : !cloud.subscriptionActive
              ? t("reminder.allowTitle")
              : confirmedSettings.enabled
                ? t("reminder.systemEnabled")
                : t("reminder.offStatus")}
        </span>
      ) : null}

      {cloud.loading ? (
        <p className="reminder-summary" role="status">
          {t("reminder.loadingCloud")}
        </p>
      ) : !cloud.membershipRole ? (
        <form className="invite-redeem-form" onSubmit={redeem}>
          <p className="reminder-summary">{t("reminder.inviteOnce")}</p>
          <label className="field full-width">
            <span>{t("reminder.inviteCode")}</span>
            <input
              autoCapitalize="characters"
              autoComplete="off"
              inputMode="text"
              maxLength={24}
              placeholder="ABCD-EF12-3456-789A-BCDE"
              type="text"
              value={inviteCode}
              onChange={(event) => {
                setInviteCode(normalizeInviteCode(event.target.value));
                setMessage("");
                setMessageIsError(false);
                cloud.clearError();
              }}
            />
          </label>
          <TurnstileWidget
            siteKey={cloudConfiguration.turnstileSiteKey}
            onToken={handleCaptchaToken}
            onError={handleCaptchaError}
          />
          <button
            className="secondary-button full-width-button"
            disabled={
              cloud.busy || !captchaToken || !isCompleteInviteCode(inviteCode)
            }
            type="submit"
          >
            {cloud.busy ? t("reminder.verifying") : t("reminder.join")}
          </button>
        </form>
      ) : (
        <>
          {installedRequired ? (
            <div className="cloud-step-card">
              <strong>{t("reminder.installIphone")}</strong>
              <p>
                {pwa.installMode === "ios-safari"
                  ? t("reminder.iosSafariInstall")
                  : t("reminder.iosOtherInstall")}
              </p>
            </div>
          ) : !cloud.subscriptionActive ? (
            <div className="cloud-step-card">
              <strong>{t("reminder.allowTitle")}</strong>
              <p>{t("reminder.allowBody")}</p>
              <button
                className="secondary-button"
                disabled={cloud.busy}
                type="button"
                onClick={() => void enable()}
              >
                {cloud.busy
                  ? t("reminder.connecting")
                  : t("reminder.allowButton")}
              </button>
            </div>
          ) : null}

          <form onSubmit={save}>
            <ReminderFields
              settings={draft}
              onChange={(next) => {
                setDraft(next);
                setMessage("");
                setMessageIsError(false);
                cloud.clearError();
              }}
            />
            <div className="settings-save-row">
              <span
                className={displayedError ? "form-error" : "success-message"}
                role={displayedError ? "alert" : "status"}
              >
                {displayedError || message}
              </span>
              <button
                className="secondary-button"
                disabled={cloud.busy || !isHalfHourScheduleValid(draft)}
                type="submit"
              >
                {t("reminder.saveSync")}
              </button>
            </div>
          </form>

          <div className="reminder-delivery-row">
            <div>
              <strong>{t("reminder.nextTime")}</strong>
              <p>
                {nextReminderLabel(
                  confirmedSettings.enabled,
                  cloud.nextReminderAt,
                  language,
                  locale,
                )}
              </p>
            </div>
            <button
              className="secondary-button"
              disabled={
                cloud.busy ||
                !cloud.subscriptionActive ||
                cloud.notificationPermission !== "granted"
              }
              type="button"
              onClick={() => void testReminder()}
            >
              {cloud.busy ? t("reminder.processing") : t("reminder.test")}
            </button>
          </div>

          <p className="reminder-notice">
            {cloud.notificationPermission === "denied"
              ? t("reminder.permissionDenied")
              : t("reminder.timezone", { timezone: getDeviceTimeZone() })}
          </p>
        </>
      )}

      {displayedError && !cloud.membershipRole ? (
        <p className="form-error" role="alert">
          {displayedError}
        </p>
      ) : null}
    </section>
  );
}
