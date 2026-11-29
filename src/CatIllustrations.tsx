import { useId } from "react";

export type CatMood =
  | "thirsty"
  | "sipping"
  | "happy"
  | "drinking"
  | "celebrating";

const STROKE = "#4A4440";
const ORANGE_PATCH = "#F6A962";
const SKY_LIGHT = "#AEE9FC";
const SKY_MID = "#6ED4F7";
const SKY_DEEP = "#2FA6D6";

function assetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}${relativePath}`;
}

const CAT_MOOD_IMAGE: Record<CatMood, string> = {
  thirsty: "art/cat-thirsty.png",
  sipping: "art/cat-sipping.png",
  happy: "art/cat-sipping.png",
  drinking: "art/cat-drinking.png",
  celebrating: "art/cat-celebrating.png",
};

const VESSEL_IMAGES = [
  "art/vessel-mug.png",
  "art/vessel-glass.png",
  "art/vessel-straw.png",
  "art/vessel-bottle.png",
] as const;

/** Pure glossy water drop badge (no cat ears or animal features). */
export function CatDropLogo({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `pure-drop-grad-${uid}`;
  const dimensions = size === "sm" ? 36 : size === "lg" ? 72 : 46;

  return (
    <span
      className={`cat-drop-logo cat-drop-${size} ${className}`.trim()}
      aria-hidden="true"
    >
      <svg
        width={dimensions}
        height={dimensions}
        viewBox="0 0 64 64"
        fill="none"
      >
        <defs>
          <linearGradient
            id={gradId}
            x1="20"
            y1="10"
            x2="46"
            y2="56"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#C8F2FF" />
            <stop offset="48%" stopColor={SKY_MID} />
            <stop offset="100%" stopColor={SKY_DEEP} />
          </linearGradient>
        </defs>
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="18"
          fill="#E8F7FE"
          stroke="#E6DDD2"
          strokeWidth="2.5"
        />
        {/* Pure glossy water drop */}
        <path
          d="M32 12C25 22 17.5 30.2 17.5 40.5C17.5 48.8 24 54.5 32 54.5C40 54.5 46.5 48.8 46.5 40.5C46.5 30.2 39 22 32 12Z"
          fill={`url(#${gradId})`}
          stroke="#2E94C4"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Glossy white highlight */}
        <path
          d="M24.2 34.5C22.8 37.8 22.8 41.2 24 44.5"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.88"
        />
        {/* Tiny water sparkles */}
        <path
          d="M49 20L50.4 23.1L53.5 24.5L50.4 25.9L49 29L47.6 25.9L44.5 24.5L47.6 23.1Z"
          fill={SKY_MID}
        />
        <circle cx="51" cy="34" r="2.2" fill="#9EE3FB" />
        <circle cx="14.5" cy="43.5" r="1.8" fill="#9EE3FB" />
      </svg>
    </span>
  );
}

/**
 * Cleanly separated Cat + Water hydration visual:
 * - Cute illustrated kitten (pure cat, never teardrop-shaped)
 * - Clean water progress meter underneath (pure water, no cat parts)
 */
export function HydrationCatScene({
  percentage,
  cappedPercentage,
  mood,
  goalLabel,
  celebrateBurst,
}: {
  percentage: number;
  cappedPercentage: number;
  mood: CatMood;
  goalLabel: string;
  celebrateBurst: boolean;
}) {
  const clamped = Math.max(0, Math.min(cappedPercentage, 100));

  return (
    <div
      className={`hydration-cat-stage mood-${mood}${celebrateBurst ? " celebrate-burst" : ""}`}
      aria-hidden="true"
    >
      <div className="hydration-cat-portrait">
        <img
          className="hydration-cat-img"
          src={assetUrl(CAT_MOOD_IMAGE[mood])}
          alt=""
          width={176}
          height={176}
          decoding="async"
        />
      </div>

      <div className="hydration-water-meter">
        <div className="hydration-meter-track">
          <div
            className="hydration-meter-fill"
            style={{ width: `${clamped}%` }}
          />
        </div>
        <div className="hydration-gauge-badge">
          <strong>{percentage}%</strong>
          <span>{goalLabel}</span>
        </div>
      </div>
    </div>
  );
}

export function OnboardingCatBanner() {
  return (
    <div className="onboarding-cat-banner" aria-hidden="true">
      <img
        src={assetUrl("art/cat-sipping.png")}
        alt=""
        width={104}
        height={104}
        decoding="async"
      />
    </div>
  );
}

export function EmptyStateCat() {
  return (
    <div className="empty-cat-illustration" aria-hidden="true">
      <img
        src={assetUrl("art/cat-thirsty.png")}
        alt=""
        width={116}
        height={116}
        decoding="async"
      />
    </div>
  );
}

export function CuteVesselIcon({
  variant,
  size = "md",
}: {
  variant: number;
  size?: "md" | "sm";
}) {
  const kind = ((variant % 4) + 4) % 4;
  const px = size === "sm" ? 36 : 52;

  return (
    <img
      className={`cute-vessel cute-vessel-${size}`}
      src={assetUrl(VESSEL_IMAGES[kind])}
      alt=""
      width={px}
      height={px}
      aria-hidden="true"
      decoding="async"
    />
  );
}

/* Navigation & Settings Icons */

export function NavTodayIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.5C9.2 7.4 6 10.7 6 15C6 18.4 8.7 21 12 21C15.3 21 18 18.4 18 15C18 10.7 14.8 7.4 12 3.5Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M9.4 14.2C9.1 15.4 9.3 16.5 9.9 17.4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function NavHistoryIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="12" width="4" height="8" rx="2" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" />
      <rect x="10" y="7" width="4" height="13" rx="2" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" />
      <rect x="16" y="4" width="4" height="16" rx="2" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

export function NavSettingsIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <ellipse cx="12" cy="15.5" rx="4.5" ry="3.6" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="6.8" cy="10.2" r="1.7" fill="currentColor" />
      <circle cx="10.2" cy="7.5" r="1.7" fill="currentColor" />
      <circle cx="13.8" cy="7.5" r="1.7" fill="currentColor" />
      <circle cx="17.2" cy="10.2" r="1.7" fill="currentColor" />
    </svg>
  );
}

export function RecordDropIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 2.5C7.6 5.9 5 8.8 5 12.4C5 15.3 7.2 17.5 10 17.5C12.8 17.5 15 15.3 15 12.4C15 8.8 12.4 5.9 10 2.5Z"
        fill={SKY_MID}
        stroke="#2E94C4"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M8.2 12C8 13 8.1 13.9 8.6 14.7" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function ProfileIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.8" fill="#FFF4E4" stroke={STROKE} strokeWidth="2" />
      <path d="M5.5 19.2C6.4 15.8 8.9 14 12 14C15.1 14 17.6 15.8 18.5 19.2" stroke={STROKE} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function ReminderBellIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.5 14V11C6.5 7.9 9 5.5 12 5.5C15 5.5 17.5 7.9 17.5 11V14L19.5 16.8H4.5L6.5 14Z" fill="#FFF1D6" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
      <path d="M10 17.2C10.4 18.6 11.1 19.5 12 19.5C12.9 19.5 13.6 18.6 14 17.2" stroke={STROKE} strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="4.2" r="1.3" fill={ORANGE_PATCH} />
    </svg>
  );
}

export function ContainersIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.5 7.5H16.5L15.2 18.5C15 19.7 14 20.5 12.8 20.5H10.2C9 20.5 8 19.7 7.8 18.5L6.5 7.5Z" fill={SKY_LIGHT} stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
      <path d="M16.5 10.5H18.5C19.6 10.5 20.5 11.4 20.5 12.5C20.5 13.6 19.6 14.5 18.5 14.5H16.2" stroke={STROKE} strokeWidth="2" strokeLinecap="round" />
      <path d="M8.5 13H14.5" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function LanguageIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4.5 6.5C4.5 5.4 5.4 4.5 6.5 4.5H17.5C18.6 4.5 19.5 5.4 19.5 6.5V14.5C19.5 15.6 18.6 16.5 17.5 16.5H10.5L6.5 20V16.5C5.4 16.5 4.5 15.6 4.5 14.5V6.5Z" fill="#EAF7FD" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="9.2" cy="10.5" r="1.1" fill={STROKE} />
      <circle cx="12" cy="10.5" r="1.1" fill={STROKE} />
      <circle cx="14.8" cy="10.5" r="1.1" fill={STROKE} />
    </svg>
  );
}

export function InstallPhoneIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="7" y="3.5" width="10" height="17" rx="3" fill="#FFFFFF" stroke={STROKE} strokeWidth="2" />
      <path d="M12 8V14M12 14L9.5 11.5M12 14L14.5 11.5" stroke={SKY_DEEP} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DataBoxIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4.5" y="6.5" width="15" height="13" rx="3.5" fill="#FFF4E8" stroke={STROKE} strokeWidth="2" />
      <path d="M4.5 11H19.5" stroke={STROKE} strokeWidth="2" />
      <circle cx="12" cy="15" r="1.7" fill={ORANGE_PATCH} />
    </svg>
  );
}
