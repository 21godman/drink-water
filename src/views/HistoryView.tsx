import { useMemo, useState, type CSSProperties, type Dispatch } from "react";
import { computeAquariumStats } from "../aquarium";
import { getDailyGoal, localDateKey } from "../appState";
import {
  HistoryCatBanner,
  RecordDropIcon,
} from "../components/BrandIllustrations";
import RecordDialog from "../components/RecordDialog";
import { useI18n } from "../i18n";
import type { AppAction, AppState, DrinkRecord } from "../types";

type HistoryViewProps = {
  state: AppState;
  dispatch?: Dispatch<AppAction>;
  now?: Date;
};

type DayBucket = {
  key: string;
  date: Date;
  records: DrinkRecord[];
  total: number;
  goal: number;
};

function buildSevenDays(state: AppState, reference: Date): DayBucket[] {
  const currentGoal = getDailyGoal(state.profile!);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(reference);
    date.setHours(12, 0, 0, 0);
    date.setDate(reference.getDate() - (6 - index));
    const key = localDateKey(date);
    const records = state.records
      .filter((record) => localDateKey(new Date(record.consumedAt)) === key)
      .sort(
        (first, second) =>
          new Date(second.consumedAt).getTime() -
          new Date(first.consumedAt).getTime(),
      );
    const earliestRecord = records[records.length - 1];

    return {
      key,
      date,
      records,
      total: records.reduce((sum, record) => sum + record.amountMl, 0),
      goal: earliestRecord?.goalMlAtTime ?? currentGoal,
    };
  });
}

export default function HistoryView({
  state,
  dispatch,
  now: externalNow,
}: HistoryViewProps) {
  const { locale, t } = useI18n();
  const now = externalNow ?? new Date();
  const todayKey = localDateKey(now);
  const [selectedDayKey, setSelectedDayKey] = useState<string>(todayKey);
  const [editingRecord, setEditingRecord] = useState<DrinkRecord | null>(null);
  const [backfillDay, setBackfillDay] = useState<DayBucket | null>(null);

  const compactDate = useMemo(
    () => new Intl.DateTimeFormat(locale, { month: "numeric", day: "numeric" }),
    [locale],
  );
  const timeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
    [locale],
  );

  const dailyGoal = getDailyGoal(state.profile!);
  const days = useMemo(() => buildSevenDays(state, now), [state, todayKey]);
  const activeDays = days.filter((day) => day.total > 0);
  const average = Math.round(
    days.reduce((sum, day) => sum + day.total, 0) / days.length,
  );
  const completedDays = days.filter((day) => day.total >= day.goal).length;
  const maxValue = Math.max(
    dailyGoal,
    ...days.map((day) => Math.max(day.total, day.goal)),
  );
  const targetRatio = dailyGoal / maxValue;
  const targetRatioValue = Number.isFinite(targetRatio)
    ? Math.max(0, Math.min(targetRatio, 1))
    : 0.85;

  const aquariumStats = useMemo(
    () => computeAquariumStats(state.aquarium, now),
    [state.aquarium, todayKey],
  );
  const streak = aquariumStats.currentStreak;

  const selectedDay =
    days.find((day) => day.key === selectedDayKey) ?? days[days.length - 1];
  const selectedDayLabel =
    selectedDay.key === todayKey
      ? t("common.today")
      : compactDate.format(selectedDay.date);

  return (
    <div className="view-shell history-view">
      <header className="app-header">
        <div>
          <p className="overline">{t("history.eyebrow")}</p>
          <h1>{t("history.heading")}</h1>
        </div>
      </header>

      <section className="history-summary" aria-label={t("history.summaryAria")}>
        <article>
          <span>{t("history.average")}</span>
          <strong>
            {average} <small>mL</small>
          </strong>
        </article>
        <article>
          <span>{t("history.completedDays")}</span>
          <strong>
            {completedDays} <small>{t("history.daysUnit")}</small>
          </strong>
        </article>
        <article>
          <span>{t("history.currentStreak")}</span>
          <strong>
            {streak} <small>{t("history.daysUnit")}</small>
          </strong>
        </article>
      </section>

      <HistoryCatBanner
        title={t("history.catBannerTitle")}
        body={
          streak >= 2
            ? t("history.catBannerGreat", { count: streak })
            : completedDays > 0
              ? t("history.catBannerKeepGoing", { count: completedDays })
              : t("history.catBannerEmpty")
        }
      />

      <section className="chart-card" aria-labelledby="chart-title">
        <div className="section-title-row">
          <div>
            <p className="overline">{t("history.overview")}</p>
            <h2 id="chart-title">{t("history.dailyAmount")}</h2>
          </div>
          <span className="goal-legend">
            <i /> {t("history.goalLegend", { amount: dailyGoal })}
          </span>
        </div>

        <div
          className="chart-interactive-grid"
          style={
            {
              "--target-ratio": String(targetRatioValue),
            } as CSSProperties
          }
          role="group"
          aria-label={t("history.chartAria", { count: completedDays })}
        >
          <div className="chart-target-line" aria-hidden="true" />
          {days.map((day, index) => {
            const heightPercent = day.total
              ? Math.max((day.total / maxValue) * 100, 8)
              : 5;
            const isComplete = day.total >= day.goal;
            const isSelected = day.key === selectedDay.key;
            const dayLabel =
              index === 6 ? t("common.today") : compactDate.format(day.date);

            return (
              <button
                key={day.key}
                type="button"
                className={`chart-day-column${isSelected ? " selected" : ""}`}
                aria-pressed={isSelected}
                aria-label={`${dayLabel} ${day.total} mL`}
                onClick={() => setSelectedDayKey(day.key)}
              >
                <span className="chart-bar-wrap" aria-hidden="true">
                  {isComplete ? (
                    <span className="chart-bar-star">★</span>
                  ) : null}
                  <span
                    className={`chart-bar-pill${isComplete ? " complete" : ""}${day.total === 0 ? " empty" : ""}`}
                    style={{ height: `${heightPercent}%` }}
                  />
                </span>
                <span className="chart-day-label">{dayLabel}</span>
              </button>
            );
          })}
        </div>
        <p className="chart-hint">{t("history.selectDayHint")}</p>
      </section>

      <section
        className="selected-day-card"
        aria-labelledby="selected-day-title"
      >
        <div className="selected-day-header">
          <div>
            <p className="overline">{t("history.details")}</p>
            <h2 id="selected-day-title">
              {t("history.selectedDayRecords", { day: selectedDayLabel })}
            </h2>
            <p className="selected-day-summary">
              {t("history.dayProgressSummary", {
                total: selectedDay.total,
                goal: selectedDay.goal,
              })}
            </p>
          </div>
          {dispatch ? (
            <button
              className="small-add-button"
              type="button"
              onClick={() => setBackfillDay(selectedDay)}
            >
              {t("history.backfillButton")}
            </button>
          ) : null}
        </div>

        {selectedDay.records.length ? (
          <ul className="record-list">
            {selectedDay.records.map((record) => (
              <li key={record.id}>
                <button
                  type="button"
                  disabled={!dispatch}
                  onClick={() => dispatch && setEditingRecord(record)}
                  aria-label={t("today.editAria", {
                    name: record.containerName,
                    amount: record.amountMl,
                  })}
                >
                  <span className="record-icon" aria-hidden="true">
                    <RecordDropIcon />
                  </span>
                  <span className="record-main">
                    <strong>{record.containerName}</strong>
                    <small>
                      {timeFormatter.format(new Date(record.consumedAt))}
                    </small>
                  </span>
                  <strong className="record-amount">
                    {record.amountMl} <small>mL</small>
                  </strong>
                  <span className="chevron" aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="selected-day-empty">{t("history.dayEmpty")}</p>
        )}
      </section>

      <section
        className="content-section recent-days"
        aria-labelledby="recent-days-title"
      >
        <div className="section-title-row">
          <div>
            <p className="overline">{t("history.details")}</p>
            <h2 id="recent-days-title">{t("history.recentDays")}</h2>
          </div>
        </div>
        <ul className="day-list">
          {days
            .slice()
            .reverse()
            .map((day, index) => {
              const ratio = Math.min((day.total / day.goal) * 100, 100);
              const isComplete = day.total >= day.goal;
              const isSelected = day.key === selectedDay.key;
              return (
                <li key={day.key}>
                  <button
                    type="button"
                    className={`day-list-button${isSelected ? " selected" : ""}`}
                    onClick={() => setSelectedDayKey(day.key)}
                  >
                    <div className="day-label">
                      <strong>
                        {index === 0
                          ? t("common.today")
                          : compactDate.format(day.date)}
                      </strong>
                      <small>
                        {isComplete
                          ? t("history.completed")
                          : day.total
                            ? t("history.keepGoing")
                            : t("history.noRecord")}
                      </small>
                    </div>
                    <div
                      className={`day-progress${isComplete ? " complete" : ""}`}
                    >
                      <i style={{ width: `${ratio}%` }} />
                    </div>
                    <strong className="day-total">
                      {day.total} <small>mL</small>
                    </strong>
                  </button>
                </li>
              );
            })}
        </ul>
        {!activeDays.length ? (
          <p className="inline-empty">{t("history.empty")}</p>
        ) : null}
      </section>

      {dispatch && editingRecord ? (
        <RecordDialog
          record={editingRecord}
          dispatch={dispatch}
          onClose={() => setEditingRecord(null)}
        />
      ) : null}

      {dispatch && backfillDay ? (
        <RecordDialog
          mode="create"
          defaultDate={backfillDay.date}
          goalMl={backfillDay.goal}
          dispatch={dispatch}
          onClose={() => setBackfillDay(null)}
        />
      ) : null}
    </div>
  );
}
