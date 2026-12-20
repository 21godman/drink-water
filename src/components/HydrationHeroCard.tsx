import type { CSSProperties } from "react";
import { useCountUp } from "../hooks/useCountUp";
import { CAT_MOOD_IMAGE, type CatMood } from "./BrandIllustrations";

export type TimeOfDay = "morning" | "afternoon" | "evening";

type HydrationHeroCardProps = {
  total: number;
  dailyGoal: number;
  percentage: number;
  cappedPercentage: number;
  mood: CatMood;
  speechText: string;
  timeOfDay: TimeOfDay;
  celebrateBurst: boolean;
  goalLabel: string;
  statusLabel: string;
  remainingLabel: string;
  progressAria: string;
};

function assetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}${relativePath}`;
}

const WAVE_PATH =
  "M0,18 C120,2 240,34 360,18 C480,2 600,34 720,18 C840,2 960,34 1080,18 C1200,2 1320,34 1440,18 L1440,36 L0,36 Z";

export default function HydrationHeroCard({
  total,
  percentage,
  cappedPercentage,
  mood,
  speechText,
  timeOfDay,
  celebrateBurst,
  goalLabel,
  statusLabel,
  remainingLabel,
  progressAria,
}: HydrationHeroCardProps) {
  const animatedTotal = useCountUp(total);
  const animatedPercent = useCountUp(percentage);
  const isComplete = percentage >= 100;
  const clamped = Math.max(0, Math.min(cappedPercentage, 100));
  const waveHeightPercent = 16 + clamped * 0.68;

  return (
    <section className="hero-card" aria-label={progressAria}>
      <div
        className={`hero-canvas time-${timeOfDay}${isComplete ? " is-complete" : ""}`}
      >
        <p className="cat-speech-bubble">{speechText}</p>

        {isComplete || celebrateBurst ? (
          <div className="hero-sparkles" aria-hidden="true">
            <span className="hero-sparkle">✦</span>
            <span className="hero-sparkle">✦</span>
          </div>
        ) : null}

        <div
          className="hero-wave-layer"
          style={
            {
              "--water-height": `${waveHeightPercent}%`,
            } as CSSProperties
          }
          aria-hidden="true"
        >
          <svg
            className="hero-wave-svg hero-wave-back"
            viewBox="0 0 1440 36"
            preserveAspectRatio="none"
          >
            <path d={WAVE_PATH} fill="currentColor" />
          </svg>
          <svg
            className="hero-wave-svg hero-wave-front"
            viewBox="0 0 1440 36"
            preserveAspectRatio="none"
          >
            <path d={WAVE_PATH} fill="currentColor" />
          </svg>
          <div className="hero-wave-body" />
        </div>

        <div
          className={`hero-cat-stage mood-${mood}${celebrateBurst ? " celebrate-burst" : ""}`}
          aria-hidden="true"
        >
          <div className="hero-cat-halo" />
          <img
            className="hero-cat-img"
            src={assetUrl(CAT_MOOD_IMAGE[mood])}
            alt=""
            width={172}
            height={172}
            decoding="async"
          />
        </div>
      </div>

      <div className="hero-summary">
        <div className="hero-summary-top">
          <span
            className={`progress-status${isComplete ? " complete" : ""}`}
          >
            {statusLabel}
          </span>
          <span className="hero-percent-badge">
            <strong>{animatedPercent}%</strong>
            <span>{goalLabel}</span>
          </span>
        </div>

        <div className="hero-metrics">
          <strong className="hero-total">
            {animatedTotal}
            <small>mL</small>
          </strong>
          <p className="hero-remaining">{remainingLabel}</p>
        </div>

        <div className="hero-meter-track" aria-hidden="true">
          <div
            className={`hero-meter-fill${isComplete ? " complete" : ""}`}
            style={{ width: `${clamped}%` }}
          />
        </div>
      </div>
    </section>
  );
}
