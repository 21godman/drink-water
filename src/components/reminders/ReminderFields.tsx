import { useI18n } from "../../i18n";
import type { ReminderIntervalMinutes, ReminderSettings } from "../../types";

const REMINDER_TIME_OPTIONS = Array.from({ length: 48 }, (_, index) => {
  const hour = String(Math.floor(index / 2)).padStart(2, "0");
  const minute = index % 2 === 0 ? "00" : "30";
  return `${hour}:${minute}`;
});

export default function ReminderFields({
  settings,
  onChange,
}: {
  settings: ReminderSettings;
  onChange: (settings: ReminderSettings) => void;
}) {
  const { t } = useI18n();
  return (
    <>
      <div className="field-grid reminder-time-grid">
        <label className="field">
          <span>{t("reminder.start")}</span>
          <select
            value={settings.startTime}
            onChange={(event) =>
              onChange({ ...settings, startTime: event.target.value })
            }
          >
            {REMINDER_TIME_OPTIONS.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{t("reminder.end")}</span>
          <select
            value={settings.endTime}
            onChange={(event) =>
              onChange({ ...settings, endTime: event.target.value })
            }
          >
            {REMINDER_TIME_OPTIONS.map((time) => (
              <option key={time} value={time}>
                {time}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="reminder-interval-heading">{t("reminder.interval")}</div>
      <div
        className="segmented-control settings-segment reminder-interval"
        aria-label={t("reminder.interval")}
      >
        {([30, 60, 90] as const).map((minutes) => (
          <label
            className={settings.intervalMinutes === minutes ? "selected" : ""}
            key={minutes}
          >
            <input
              type="radio"
              name="reminder-interval"
              checked={settings.intervalMinutes === minutes}
              onChange={() =>
                onChange({
                  ...settings,
                  intervalMinutes: minutes as ReminderIntervalMinutes,
                })
              }
            />
            {t("common.minutes", { count: minutes })}
          </label>
        ))}
      </div>
    </>
  );
}
