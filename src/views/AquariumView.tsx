import { useEffect, useMemo, type Dispatch } from "react";
import { getDayGoal, isSameLocalDay } from "../appState";
import {
  AQUARIUM_COMPANIONS,
  AQUARIUM_ZONES,
  computeAquariumStats,
  MAX_EQUIPPED_COMPANIONS,
} from "../aquarium";
import { ZoneAccentIcon } from "../components/AquariumIllustrations";
import AquariumStage from "../components/AquariumStage";
import type { CatMood } from "../components/BrandIllustrations";
import { useI18n, type TranslationKey } from "../i18n";
import type { AppAction, AppState } from "../types";

type AquariumViewProps = {
  state: AppState;
  dispatch: Dispatch<AppAction>;
  now?: Date;
};

function assetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}${relativePath}`;
}

function formatLiters(ml: number): string {
  const liters = ml / 1000;
  return liters >= 10 ? String(Math.round(liters)) : liters.toFixed(1);
}

export default function AquariumView({
  state,
  dispatch,
  now: externalNow,
}: AquariumViewProps) {
  const { t } = useI18n();
  const now = externalNow ?? new Date();
  const stats = useMemo(
    () => computeAquariumStats(state.aquarium, now),
    [state.aquarium, now],
  );

  useEffect(() => {
    if (stats.hasNewUnlock) {
      dispatch({ type: "markAquariumSeen" });
    }
  }, [dispatch, stats.hasNewUnlock]);

  const todayRecords = state.records.filter((record) =>
    isSameLocalDay(record.consumedAt, now),
  );
  const dailyGoal = getDayGoal(todayRecords, state.profile!);
  const todayTotal = todayRecords.reduce(
    (sum, record) => sum + record.amountMl,
    0,
  );
  const todayPercentage = Math.round((todayTotal / dailyGoal) * 100);
  const todayRemaining = Math.max(dailyGoal - todayTotal, 0);

  const mood: CatMood =
    todayPercentage >= 100
      ? "celebrating"
      : todayPercentage >= 50
        ? "happy"
        : todayPercentage > 0
          ? "sipping"
          : "thirsty";

  const activeZoneName = t(
    `aquarium.zone.${stats.activeZone}.name` as TranslationKey,
  );
  const equippedIds = state.aquarium.equippedCompanionIds;
  const isSlotsFull = equippedIds.length >= MAX_EQUIPPED_COMPANIONS;

  const previousThreshold = stats.nextCompanion
    ? AQUARIUM_COMPANIONS.slice(
        0,
        AQUARIUM_COMPANIONS.findIndex(
          (companion) => companion.id === stats.nextCompanion?.id,
        ),
      ).pop()?.requiredDays ?? 0
    : 30;
  const nextProgressRatio = stats.nextCompanion
    ? Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((stats.completedDays - previousThreshold) /
              Math.max(stats.nextCompanion.requiredDays - previousThreshold, 1)) *
              100,
          ),
        ),
      )
    : 100;

  return (
    <div className="view-shell aquarium-view">
      <header className="app-header">
        <div className="app-header-main">
          <p className="overline">{t("aquarium.eyebrow")}</p>
          <h1>{activeZoneName}</h1>
        </div>
        <div className="app-header-actions">
          <span className="aquarium-count-pill">
            {stats.unlockedCompanions.length} / {AQUARIUM_COMPANIONS.length}
          </span>
        </div>
      </header>

      <section
        className="aquarium-stats-row"
        aria-label={t("aquarium.statsAria")}
      >
        <article>
          <span>{t("aquarium.statCompletedDays")}</span>
          <strong>
            {stats.completedDays}
            <small>{t("history.daysUnit")}</small>
          </strong>
        </article>
        <article>
          <span>{t("aquarium.statBestStreak")}</span>
          <strong>
            {stats.bestStreak}
            <small>{t("history.daysUnit")}</small>
          </strong>
        </article>
        <article>
          <span>{t("aquarium.statLifetimeLiters")}</span>
          <strong>
            {formatLiters(stats.lifetimeMl)}
            <small>L</small>
          </strong>
        </article>
      </section>

      <AquariumStage
        activeZone={stats.activeZone}
        equippedCompanionIds={equippedIds}
        mood={mood}
      />

      <section
        className="aquarium-progress-card"
        aria-label={t("aquarium.progressCardAria")}
      >
        {stats.nextCompanion ? (
          <div className="aquarium-next-row">
            <div
              className="aquarium-next-silhouette"
              aria-hidden="true"
            >
              <img
                src={assetUrl(stats.nextCompanion.image)}
                alt=""
                width={58}
                height={58}
                draggable={false}
                className="companion-silhouette-img"
              />
              <span className="silhouette-question">?</span>
            </div>
            <div className="aquarium-next-body">
              <div className="aquarium-next-header">
                <strong>
                  {t("aquarium.nextMysteryTitle", {
                    days: stats.remainingDaysForNext,
                  })}
                </strong>
                <span className="aquarium-next-step">
                  {stats.completedDays} / {stats.nextCompanion.requiredDays}
                </span>
              </div>
              <div className="aquarium-next-track" aria-hidden="true">
                <i style={{ width: `${nextProgressRatio}%` }} />
              </div>
              <p className="aquarium-next-status">
                {stats.todayCompleted
                  ? t("aquarium.todayDone")
                  : t("aquarium.todayNeed", { amount: todayRemaining })}
              </p>
            </div>
          </div>
        ) : (
          <div className="aquarium-all-complete">
            <span className="aquarium-complete-star" aria-hidden="true">
              ★
            </span>
            <div>
              <strong>{t("aquarium.allUnlockedTitle")}</strong>
              <p>{t("aquarium.allUnlockedBody")}</p>
            </div>
          </div>
        )}

        <div
          className="aquarium-zone-strip"
          role="group"
          aria-label={t("aquarium.zonePickerAria")}
        >
          {AQUARIUM_ZONES.map((zone) => {
            const isUnlocked = stats.unlockedZoneIds.has(zone.id);
            const isActive = stats.activeZone === zone.id;
            const zoneLabel = t(
              `aquarium.zone.${zone.id}.name` as TranslationKey,
            );
            return (
              <button
                key={zone.id}
                type="button"
                className={`zone-chip${isActive ? " active" : ""}${!isUnlocked ? " locked" : ""}`}
                disabled={!isUnlocked}
                aria-pressed={isActive}
                onClick={() =>
                  dispatch({ type: "selectAquariumZone", zoneId: zone.id })
                }
              >
                <ZoneAccentIcon id={zone.id} />
                <span className="zone-chip-text">
                  <strong>{zoneLabel}</strong>
                  {!isUnlocked ? (
                    <small>
                      {t("aquarium.zoneLock", {
                        count: zone.requiredCompanions,
                      })}
                    </small>
                  ) : null}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section
        className="content-section aquarium-collection-section"
        aria-labelledby="aquarium-collection-title"
      >
        <div className="section-title-row">
          <div>
            <p className="overline">{t("aquarium.collectionEyebrow")}</p>
            <h2 id="aquarium-collection-title">
              {t("aquarium.collectionTitle")}
            </h2>
          </div>
          <span className="record-count">
            {t("aquarium.slotCount", {
              count: equippedIds.length,
              max: MAX_EQUIPPED_COMPANIONS,
            })}
          </span>
        </div>

        <p className="aquarium-rule-note">{t("aquarium.ruleNote")}</p>

        <ul className="companion-grid">
          {AQUARIUM_COMPANIONS.map((companion) => {
            const isUnlocked = stats.unlockedCompanionIds.has(companion.id);
            const isEquipped = equippedIds.includes(companion.id);

            if (!isUnlocked) {
              return (
                <li
                  key={companion.id}
                  className="companion-card is-locked"
                  aria-label={t("aquarium.lockedCardAria", {
                    days: companion.requiredDays,
                  })}
                >
                  <div className="companion-art-wrap" aria-hidden="true">
                    <img
                      src={assetUrl(companion.image)}
                      alt=""
                      width={108}
                      height={108}
                      draggable={false}
                      className="companion-silhouette-img"
                    />
                    <span className="silhouette-question is-large">?</span>
                  </div>
                  <h3>{t("aquarium.mysteryName")}</h3>
                  <p className="companion-unlock-req">
                    {t("aquarium.unlockRequirement", {
                      days: companion.requiredDays,
                    })}
                  </p>
                </li>
              );
            }

            const name = t(
              `aquarium.companion.${companion.id}.name` as TranslationKey,
            );
            const desc = t(
              `aquarium.companion.${companion.id}.desc` as TranslationKey,
            );
            const disableEquip = !isEquipped && isSlotsFull;

            return (
              <li
                key={companion.id}
                className={`companion-card is-unlocked${isEquipped ? " is-equipped" : ""}`}
              >
                <div className="companion-art-wrap">
                  <img
                    src={assetUrl(companion.image)}
                    alt={name}
                    width={108}
                    height={108}
                    draggable={false}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <h3>{name}</h3>
                <p className="companion-desc">{desc}</p>
                <button
                  type="button"
                  className={`companion-toggle${isEquipped ? " active" : ""}`}
                  disabled={disableEquip}
                  aria-pressed={isEquipped}
                  onClick={() =>
                    dispatch({
                      type: "toggleAquariumCompanion",
                      companionId: companion.id,
                    })
                  }
                >
                  {isEquipped
                    ? t("aquarium.inTank")
                    : disableEquip
                      ? t("aquarium.tankFull")
                      : t("aquarium.putInTank")}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
