import { useEffect, useState, type Dispatch, type FormEvent } from "react";
import { useI18n } from "../../i18n";
import type { AppAction, ReminderSettings } from "../../types";
import { isHalfHourScheduleValid } from "../../utils/validation";
import { ReminderBellIcon } from "../BrandIllustrations";
import ReminderFields from "./ReminderFields";

export default function LocalReminderCard({
  settings,
  dispatch,
}: {
  settings: ReminderSettings;
  dispatch: Dispatch<AppAction>;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(settings);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  useEffect(() => setDraft(settings), [settings]);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isHalfHourScheduleValid(draft)) {
      setMessage(t("reminder.invalidSchedule"));
      setMessageIsError(true);
      return;
    }
    dispatch({ type: "updateReminderSettings", settings: draft });
    setMessage(t("reminder.saved"));
    setMessageIsError(false);
  }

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
            {settings.enabled
              ? t("reminder.enabledPreference")
              : t("reminder.off")}
          </p>
        </div>
        <label className="switch">
          <input
            aria-label={t("reminder.toggleAria")}
            type="checkbox"
            checked={settings.enabled}
            onChange={(event) => {
              setMessage("");
              setMessageIsError(false);
              dispatch({
                type: "updateReminderSettings",
                settings: { ...settings, enabled: event.target.checked },
              });
            }}
          />
          <span aria-hidden="true" />
        </label>
      </div>
      {settings.enabled ? (
        <form onSubmit={save}>
          <ReminderFields
            settings={draft}
            onChange={(next) => {
              setDraft(next);
              setMessage("");
              setMessageIsError(false);
            }}
          />
          <div className="settings-save-row">
            <span
              className={messageIsError ? "form-error" : "success-message"}
              role={messageIsError ? "alert" : "status"}
            >
              {message}
            </span>
            <button className="secondary-button" type="submit">
              {t("reminder.save")}
            </button>
          </div>
        </form>
      ) : (
        <p className="reminder-summary">
          {t("reminder.localSummary", {
            start: settings.startTime,
            end: settings.endTime,
            minutes: settings.intervalMinutes,
          })}
        </p>
      )}
      <p className="reminder-notice">{t("reminder.localNotice")}</p>
    </section>
  );
}
