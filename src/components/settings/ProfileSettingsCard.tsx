import { useEffect, useState, type Dispatch, type FormEvent } from "react";
import { getDailyGoal, getDayGoal, isSameLocalDay } from "../../appState";
import { useI18n } from "../../i18n";
import type { AppAction, DrinkRecord, UserProfile } from "../../types";
import { parsePositiveNumber } from "../../utils/validation";
import { ProfileIcon } from "../BrandIllustrations";

export default function ProfileSettingsCard({
  profile,
  records,
  dispatch,
}: {
  profile: UserProfile;
  records: readonly DrinkRecord[];
  dispatch: Dispatch<AppAction>;
}) {
  const { t } = useI18n();
  const [height, setHeight] = useState(String(profile.heightCm));
  const [weight, setWeight] = useState(String(profile.weightKg));
  const [goalMode, setGoalMode] = useState<UserProfile["goalMode"]>(
    profile.goalMode,
  );
  const [customGoal, setCustomGoal] = useState(
    profile.customGoalMl ? String(profile.customGoalMl) : "",
  );
  const [profileStatus, setProfileStatus] = useState<
    "invalid" | "updated" | "goal-tomorrow" | null
  >(null);

  useEffect(() => {
    setHeight(String(profile.heightCm));
    setWeight(String(profile.weightKg));
    setGoalMode(profile.goalMode);
    setCustomGoal(profile.customGoalMl ? String(profile.customGoalMl) : "");
    // Compare values: every refresh from storage creates a new profile object,
    // and that must not erase what the user is typing.
  }, [
    profile.heightCm,
    profile.weightKg,
    profile.goalMode,
    profile.customGoalMl,
  ]);

  const parsedHeight = parsePositiveNumber(height);
  const parsedWeight = parsePositiveNumber(weight);
  const parsedCustomGoal = customGoal ? parsePositiveNumber(customGoal) : null;
  const draftValid =
    parsedHeight !== null &&
    parsedWeight !== null &&
    (goalMode === "formula" || parsedCustomGoal !== null);
  const draftProfile: UserProfile | null = draftValid
    ? {
        heightCm: parsedHeight,
        weightKg: parsedWeight,
        goalMode,
        customGoalMl: parsedCustomGoal,
      }
    : null;

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draftProfile) {
      setProfileStatus("invalid");
      return;
    }
    const now = new Date();
    const todayRecords = records.filter((record) =>
      isSameLocalDay(record.consumedAt, now),
    );
    const startsTomorrow =
      getDayGoal(todayRecords, draftProfile) !== getDailyGoal(draftProfile);
    dispatch({ type: "updateProfile", profile: draftProfile });
    setProfileStatus(startsTomorrow ? "goal-tomorrow" : "updated");
  }

  return (
    <section className="settings-card" aria-labelledby="profile-title">
      <div className="settings-heading">
        <span className="settings-icon" aria-hidden="true">
          <ProfileIcon />
        </span>
        <div>
          <h2 id="profile-title">{t("settings.profileTitle")}</h2>
          <p>
            {t("settings.currentGoal", {
              amount: getDailyGoal(profile),
            })}
          </p>
        </div>
      </div>
      <form onSubmit={saveProfile}>
        <div className="field-grid">
          <label className="field">
            <span>{t("onboarding.height")}</span>
            <span className="input-with-unit">
              <input
                min="1"
                type="number"
                value={height}
                onChange={(event) => {
                  setHeight(event.target.value);
                  setProfileStatus(null);
                }}
              />
              <small>cm</small>
            </span>
          </label>
          <label className="field">
            <span>{t("onboarding.weight")}</span>
            <span className="input-with-unit">
              <input
                min="1"
                type="number"
                value={weight}
                onChange={(event) => {
                  setWeight(event.target.value);
                  setProfileStatus(null);
                }}
              />
              <small>kg</small>
            </span>
          </label>
        </div>
        <div
          className="segmented-control settings-segment"
          aria-label={t("onboarding.goalModeAria")}
        >
          <label className={goalMode === "formula" ? "selected" : ""}>
            <input
              type="radio"
              name="settings-goal-mode"
              checked={goalMode === "formula"}
              onChange={() => {
                setGoalMode("formula");
                setProfileStatus(null);
              }}
            />
            {t("onboarding.autoGoal")}
          </label>
          <label className={goalMode === "custom" ? "selected" : ""}>
            <input
              type="radio"
              name="settings-goal-mode"
              checked={goalMode === "custom"}
              onChange={() => {
                setGoalMode("custom");
                setProfileStatus(null);
              }}
            />
            {t("onboarding.customGoal")}
          </label>
        </div>
        {goalMode === "custom" ? (
          <label className="field full-width">
            <span>{t("onboarding.customDailyGoal")}</span>
            <span className="input-with-unit">
              <input
                min="1"
                type="number"
                value={customGoal}
                onChange={(event) => {
                  setCustomGoal(event.target.value);
                  setProfileStatus(null);
                }}
              />
              <small>mL</small>
            </span>
          </label>
        ) : (
          <div className="formula-note">
            <span>{t("settings.formulaSuggested")}</span>
            <strong>{draftProfile ? getDailyGoal(draftProfile) : "—"} mL</strong>
            <small>{t("onboarding.formula")}</small>
          </div>
        )}
        <div className="settings-save-row">
          <span
            className={
              profileStatus === "invalid" ? "form-error" : "success-message"
            }
            role={profileStatus === "invalid" ? "alert" : "status"}
          >
            {profileStatus
              ? t(
                  profileStatus === "invalid"
                    ? "settings.invalidProfile"
                    : profileStatus === "goal-tomorrow"
                      ? "settings.updatedGoalTomorrow"
                      : "settings.updated",
                )
              : ""}
          </span>
          <button className="secondary-button" type="submit">
            {t("settings.saveProfile")}
          </button>
        </div>
      </form>
    </section>
  );
}
