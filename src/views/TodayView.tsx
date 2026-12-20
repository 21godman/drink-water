import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
} from "react";
import {
  createId,
  getDailyGoal,
  isSameLocalDay,
  localDateKey,
} from "../appState";
import {
  CatDropLogo,
  EmptyStateCat,
  RecordDropIcon,
  type CatMood,
} from "../components/BrandIllustrations";
import CustomDrinkSheet from "../components/CustomDrinkSheet";
import HydrationHeroCard, {
  type TimeOfDay,
} from "../components/HydrationHeroCard";
import QuickAddGrid from "../components/QuickAddGrid";
import RecordDialog from "../components/RecordDialog";
import UndoToast from "../components/UndoToast";
import { useI18n } from "../i18n";
import type { AppAction, AppState, DrinkRecord } from "../types";

type TodayViewProps = {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  now?: Date;
};

function getTimeOfDay(date: Date): TimeOfDay {
  const hour = date.getHours();
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

function computeStreak(state: AppState, now: Date): number {
  const currentGoal = getDailyGoal(state.profile!);
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setHours(12, 0, 0, 0);
    date.setDate(now.getDate() - (6 - index));
    const key = localDateKey(date);
    const records = state.records
      .filter((record) => localDateKey(new Date(record.consumedAt)) === key)
      .sort(
        (first, second) =>
          new Date(first.consumedAt).getTime() -
          new Date(second.consumedAt).getTime(),
      );
    return {
      total: records.reduce((sum, record) => sum + record.amountMl, 0),
      goal: records[0]?.goalMlAtTime ?? currentGoal,
    };
  });

  let streak = 0;
  for (let index = days.length - 1; index >= 0; index -= 1) {
    if (days[index].total >= days[index].goal) streak += 1;
    else if (days[index].total > 0 || index < days.length - 1) break;
  }
  return streak;
}

export default function TodayView({
  state,
  dispatch,
  now: externalNow,
}: TodayViewProps) {
  const { locale, t } = useI18n();
  const now = externalNow ?? new Date();
  const todayKey = localDateKey(now);
  const [selectedRecord, setSelectedRecord] = useState<DrinkRecord | null>(null);
  const [showCustomSheet, setShowCustomSheet] = useState(false);
  const [justDrank, setJustDrank] = useState(false);
  const [celebrateBurst, setCelebrateBurst] = useState(false);
  const [splash, setSplash] = useState<{
    key: number;
    containerId: string;
    amountMl: number;
  } | null>(null);
  const [undoEntry, setUndoEntry] = useState<{
    id: string;
    containerName: string;
    amountMl: number;
  } | null>(null);

  const drinkTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const splashTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const splashSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (drinkTimerRef.current !== null) window.clearTimeout(drinkTimerRef.current);
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
      if (splashTimerRef.current !== null) window.clearTimeout(splashTimerRef.current);
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    };
  }, []);

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        month: "long",
        day: "numeric",
        weekday: "long",
      }),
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
  const todayRecords = useMemo(
    () =>
      state.records
        .filter((record) => isSameLocalDay(record.consumedAt, now))
        .sort(
          (first, second) =>
            new Date(second.consumedAt).getTime() -
            new Date(first.consumedAt).getTime(),
        ),
    [state.records, todayKey],
  );
  const total = todayRecords.reduce((sum, record) => sum + record.amountMl, 0);
  const percentage = Math.round((total / dailyGoal) * 100);
  const cappedPercentage = Math.min(percentage, 100);
  const remaining = Math.max(dailyGoal - total, 0);
  const streak = useMemo(() => computeStreak(state, now), [state, todayKey]);
  const timeOfDay = getTimeOfDay(now);
  const greetingKey =
    timeOfDay === "morning"
      ? "today.greetingMorning"
      : timeOfDay === "afternoon"
        ? "today.greetingAfternoon"
        : "today.greetingEvening";

  const mood: CatMood = justDrank
    ? "drinking"
    : percentage >= 100
      ? "celebrating"
      : percentage >= 50
        ? "happy"
        : percentage > 0
          ? "sipping"
          : "thirsty";

  const speechKey =
    mood === "drinking"
      ? "today.catDrinking"
      : mood === "celebrating"
        ? "today.catComplete"
        : mood === "happy"
          ? "today.catHappy"
          : mood === "sipping"
            ? "today.catSipping"
            : "today.catThirsty";

  function logDrink(
    containerId: string | null,
    containerName: string,
    volumeMl: number,
  ) {
    const nextTotal = total + volumeMl;
    const crossedGoal = total < dailyGoal && nextTotal >= dailyGoal;
    const id = createId("record");

    dispatch({
      type: "addRecord",
      record: {
        id,
        amountMl: volumeMl,
        consumedAt: new Date().toISOString(),
        containerId,
        containerName,
        isDemo: false,
        goalMlAtTime: dailyGoal,
      },
    });

    setJustDrank(true);
    if (drinkTimerRef.current !== null) window.clearTimeout(drinkTimerRef.current);
    drinkTimerRef.current = window.setTimeout(() => setJustDrank(false), 1400);

    if (containerId) {
      splashSeqRef.current += 1;
      setSplash({ key: splashSeqRef.current, containerId, amountMl: volumeMl });
      if (splashTimerRef.current !== null) window.clearTimeout(splashTimerRef.current);
      splashTimerRef.current = window.setTimeout(() => setSplash(null), 900);
    }

    setUndoEntry({ id, containerName, amountMl: volumeMl });
    if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = window.setTimeout(() => setUndoEntry(null), 4500);

    if (crossedGoal) {
      setCelebrateBurst(true);
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
      burstTimerRef.current = window.setTimeout(() => setCelebrateBurst(false), 1800);
    }
  }

  function handleUndo() {
    if (!undoEntry) return;
    dispatch({ type: "deleteRecord", id: undoEntry.id });
    setUndoEntry(null);
    if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
  }

  return (
    <div className="view-shell today-view">
      <header className="app-header">
        <div className="app-header-main">
          <p className="overline">
            {dateFormatter.format(now)}
            <span className="today-greeting">· {t(greetingKey)}</span>
          </p>
          <h1>{t("today.heading")}</h1>
        </div>
        <div className="app-header-actions">
          {streak > 0 ? (
            <span className="streak-pill">
              <span aria-hidden="true">✦</span>
              {t("today.streakBadge", { count: streak })}
            </span>
          ) : null}
          <CatDropLogo size="sm" />
        </div>
      </header>

      <HydrationHeroCard
        total={total}
        dailyGoal={dailyGoal}
        percentage={percentage}
        cappedPercentage={cappedPercentage}
        mood={mood}
        speechText={t(speechKey)}
        timeOfDay={timeOfDay}
        celebrateBurst={celebrateBurst}
        goalLabel={t("today.goal", { amount: dailyGoal })}
        statusLabel={
          percentage >= 100 ? t("today.goalComplete") : t("today.progress")
        }
        remainingLabel={
          remaining > 0
            ? t("today.remaining", { amount: remaining })
            : t("today.exceeded", {
                amount: total - dailyGoal,
              })
        }
        progressAria={t("today.progressAria", { total, goal: dailyGoal })}
      />

      <QuickAddGrid
        containers={state.containers}
        splash={splash}
        onQuickDrink={(id, name, volume) => logDrink(id, name, volume)}
        onOpenCustom={() => setShowCustomSheet(true)}
      />

      <section
        className="content-section records-section"
        aria-labelledby="today-records-title"
      >
        <div className="section-title-row">
          <div>
            <p className="overline">{t("today.timelineEyebrow")}</p>
            <h2 id="today-records-title">{t("today.recordsTitle")}</h2>
          </div>
          <span className="record-count">
            {t("today.recordCount", { count: todayRecords.length })}
          </span>
        </div>

        {todayRecords.length ? (
          <ul className="record-list">
            {todayRecords.map((record) => (
              <li key={record.id}>
                <button
                  type="button"
                  onClick={() => setSelectedRecord(record)}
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
          <div className="empty-state">
            <EmptyStateCat />
            <h3>{t("today.emptyTitle")}</h3>
            <p>{t("today.emptyBody")}</p>
          </div>
        )}
      </section>

      {undoEntry ? (
        <UndoToast
          containerName={undoEntry.containerName}
          amountMl={undoEntry.amountMl}
          onUndo={handleUndo}
        />
      ) : null}

      {showCustomSheet ? (
        <CustomDrinkSheet
          onClose={() => setShowCustomSheet(false)}
          onAdd={(amountMl) => logDrink(null, t("today.customAdd"), amountMl)}
        />
      ) : null}

      {selectedRecord ? (
        <RecordDialog
          record={selectedRecord}
          dispatch={dispatch}
          onClose={() => setSelectedRecord(null)}
        />
      ) : null}
    </div>
  );
}
