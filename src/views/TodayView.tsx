import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
} from "react";
import {
  computeAquariumStats,
  syncAquariumForDates,
} from "../aquarium";
import {
  createId,
  getDayGoal,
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
import { useI18n, type TranslationKey } from "../i18n";
import type { AppAction, AppState, DrinkRecord } from "../types";

type TodayViewProps = {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  now?: Date;
  onOpenAquarium?: () => void;
};

function getTimeOfDay(date: Date): TimeOfDay {
  const hour = date.getHours();
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

export default function TodayView({
  state,
  dispatch,
  now: externalNow,
  onOpenAquarium,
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
  const [unlockedCompanionId, setUnlockedCompanionId] = useState<string | null>(
    null,
  );

  const drinkTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const splashTimerRef = useRef<number | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const unlockTimerRef = useRef<number | null>(null);
  const splashSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (drinkTimerRef.current !== null) window.clearTimeout(drinkTimerRef.current);
      if (burstTimerRef.current !== null) window.clearTimeout(burstTimerRef.current);
      if (splashTimerRef.current !== null) window.clearTimeout(splashTimerRef.current);
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
      if (unlockTimerRef.current !== null) window.clearTimeout(unlockTimerRef.current);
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
  const dailyGoal = getDayGoal(todayRecords, state.profile!);
  const total = todayRecords.reduce((sum, record) => sum + record.amountMl, 0);
  const percentage = Math.round((total / dailyGoal) * 100);
  const cappedPercentage = Math.min(percentage, 100);
  const remaining = Math.max(dailyGoal - total, 0);
  const aquariumStats = useMemo(
    () => computeAquariumStats(state.aquarium, now),
    [state.aquarium, todayKey],
  );
  const streak = aquariumStats.currentStreak;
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
    const newRecord: DrinkRecord = {
      id,
      amountMl: volumeMl,
      consumedAt: new Date().toISOString(),
      containerId,
      containerName,
      isDemo: false,
      goalMlAtTime: dailyGoal,
    };

    const beforeStats = computeAquariumStats(state.aquarium, now);
    const nextAquarium = syncAquariumForDates(
      state.aquarium,
      [...state.records, newRecord],
      state.profile,
      [localDateKey(new Date(newRecord.consumedAt))],
    );
    const afterStats = computeAquariumStats(nextAquarium, now);
    const newlyUnlocked = afterStats.unlockedCompanions.find(
      (companion) => !beforeStats.unlockedCompanionIds.has(companion.id),
    );

    dispatch({
      type: "addRecord",
      record: newRecord,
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

    if (newlyUnlocked) {
      setUnlockedCompanionId(newlyUnlocked.id);
      if (unlockTimerRef.current !== null) window.clearTimeout(unlockTimerRef.current);
      unlockTimerRef.current = window.setTimeout(
        () => setUnlockedCompanionId(null),
        5500,
      );
    }
  }

  function handleUndo() {
    if (!undoEntry) return;
    dispatch({ type: "deleteRecord", id: undoEntry.id });
    setUndoEntry(null);
    setUnlockedCompanionId(null);
    if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
    if (unlockTimerRef.current !== null) window.clearTimeout(unlockTimerRef.current);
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

      {unlockedCompanionId ? (
        <button
          type="button"
          className="unlock-banner"
          onClick={() => {
            setUnlockedCompanionId(null);
            onOpenAquarium?.();
          }}
        >
          <span className="unlock-banner-icon" aria-hidden="true">
            ✦
          </span>
          <span className="unlock-banner-main">
            <strong>
              {t("today.unlockTitle", {
                name: t(
                  `aquarium.companion.${unlockedCompanionId}.name` as TranslationKey,
                ),
              })}
            </strong>
            <small>{t("today.unlockAction")}</small>
          </span>
        </button>
      ) : null}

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
