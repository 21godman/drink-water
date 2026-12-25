import { useId } from "react";

export type CatMood =
  | "thirsty"
  | "sipping"
  | "happy"
  | "drinking"
  | "celebrating";

const INK = "#4A3F38";
const WATER_LIGHT = "#DDF2FA";
const WATER_MID = "#74C6E2";
const WATER_DEEP = "#3495BC";
const APRICOT = "#E59965";
const CREAM = "#FFF8EC";

function assetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}${relativePath}`;
}

/**
 * 對應 public/art/ 中的 6 張獨立、真正透明去背鯊魚貓插畫（貓福珊迪風格）。
 */
export const CAT_MOOD_IMAGE: Record<CatMood, string> = {
  thirsty: "art/cat-thirsty.webp",
  sipping: "art/cat-sipping.webp",
  happy: "art/cat-happy.webp",
  drinking: "art/cat-drinking.webp",
  celebrating: "art/cat-celebrating.webp",
};

export const SCENE_IMAGE = {
  onboarding: "art/cat-sipping.webp",
  empty: "art/cat-thirsty.webp",
  history: "art/cat-happy.webp",
  settings: "art/cat-settings.webp",
  update: "art/cat-celebrating.webp",
};

/** 乾淨純粹的一般水滴徽章 */
export function CatDropLogo({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `drop-grad-${uid}`;
  const dimensions = size === "sm" ? 36 : size === "lg" ? 68 : 42;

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
            y1="12"
            x2="46"
            y2="54"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#C8E9F7" />
            <stop offset="52%" stopColor={WATER_MID} />
            <stop offset="100%" stopColor={WATER_DEEP} />
          </linearGradient>
        </defs>
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="18"
          fill="#F4F9FC"
          stroke="#DFD2BE"
          strokeWidth="2.2"
        />
        <path
          d="M32 13C25 22.8 18 30.8 18 40.2C18 48 24.2 53.5 32 53.5C39.8 53.5 46 48 46 40.2C46 30.8 39 22.8 32 13Z"
          fill={`url(#${gradId})`}
          stroke={INK}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M24.6 34.8C23.3 38 23.4 41.2 24.5 44.2"
          stroke="#FFFDF8"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.88"
        />
        <circle cx="48.5" cy="21" r="2.6" fill="#E6B344" opacity="0.86" />
        <circle cx="51" cy="31" r="1.8" fill={WATER_MID} opacity="0.85" />
      </svg>
    </span>
  );
}

export function OnboardingCatBanner() {
  return (
    <div className="onboarding-cat-banner" aria-hidden="true">
      <img
        src={assetUrl(SCENE_IMAGE.onboarding)}
        alt=""
        width={152}
        height={152}
        decoding="async"
      />
    </div>
  );
}

export function EmptyStateCat() {
  return (
    <div className="empty-cat-illustration" aria-hidden="true">
      <img
        src={assetUrl(SCENE_IMAGE.empty)}
        alt=""
        width={126}
        height={126}
        decoding="async"
      />
    </div>
  );
}

export function UpdateCat() {
  return (
    <div className="update-cat-illustration" aria-hidden="true">
      <img
        src={assetUrl(SCENE_IMAGE.update)}
        alt=""
        width={176}
        height={176}
        decoding="async"
      />
    </div>
  );
}

export function HistoryCatBanner({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <section className="history-cat-banner" aria-label={title}>
      <img
        src={assetUrl(SCENE_IMAGE.history)}
        alt=""
        width={84}
        height={84}
        decoding="async"
      />
      <div>
        <strong>{title}</strong>
        <p>{body}</p>
      </div>
    </section>
  );
}

export function SettingsCatBanner({
  title,
  body,
}: {
  title: string;
  body: string;
}) {
  return (
    <section className="settings-cat-banner" aria-label={title}>
      <img
        src={assetUrl(SCENE_IMAGE.settings)}
        alt=""
        width={80}
        height={80}
        decoding="async"
      />
      <div>
        <strong>{title}</strong>
        <p>{body}</p>
      </div>
    </section>
  );
}

/**
 * 輕量手繪感向量器皿圖示（統一暖茶墨線條＋淡天青水彩填色，取代舊版粗線貼圖）。
 * 0: 馬克杯、1: 玻璃杯、2: 吸管隨行杯、3: 水壺
 */
export function CuteVesselIcon({
  variant,
  size = "md",
}: {
  variant: number;
  size?: "md" | "sm";
}) {
  const kind = ((variant % 4) + 4) % 4;
  const px = size === "sm" ? 34 : 42;

  return (
    <span className={`cute-vessel cute-vessel-${size}`} aria-hidden="true">
      <svg width={px} height={px} viewBox="0 0 48 48" fill="none">
        {kind === 0 ? (
          /* 馬克杯 */
          <>
            <path
              d="M11 16H33V31C33 35.4 29.4 39 25 39H19C14.6 39 11 35.4 11 31V16Z"
              fill={CREAM}
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M13 24C16 22.5 28 22.5 31 24V31C31 34.3 28.3 37 25 37H19C15.7 37 13 34.3 13 31V24Z"
              fill={WATER_LIGHT}
            />
            <path
              d="M33 20H36.2C38.8 20 40.8 22 40.8 24.5C40.8 27 38.8 29 36.2 29H33"
              stroke={INK}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
            <ellipse
              cx="22"
              cy="16"
              rx="11"
              ry="3.2"
              fill={WATER_MID}
              fillOpacity="0.65"
              stroke={INK}
              strokeWidth="2"
            />
            <path d="M16 27V32" stroke="#FFFDF8" strokeWidth="2.2" strokeLinecap="round" opacity="0.9" />
          </>
        ) : kind === 1 ? (
          /* 玻璃杯 */
          <>
            <path
              d="M13 11H35L32.2 37.5C32 39.2 30.6 40.5 28.9 40.5H19.1C17.4 40.5 16 39.2 15.8 37.5L13 11Z"
              fill="#F6FBFD"
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M14.7 22C17.5 20.6 30.5 20.6 33.3 22L31.4 37C31.3 38.1 30.4 38.9 29.3 38.9H18.7C17.6 38.9 16.7 38.1 16.6 37L14.7 22Z"
              fill={WATER_MID}
              fillOpacity="0.68"
            />
            <rect x="20" y="26" width="6.5" height="6.5" rx="2" fill="#FFFDF8" fillOpacity="0.72" transform="rotate(14 23 29)" />
            <ellipse cx="24" cy="11" rx="11" ry="2.7" fill="#FFFDF8" stroke={INK} strokeWidth="2" />
          </>
        ) : kind === 2 ? (
          /* 吸管隨行杯 */
          <>
            <path
              d="M25.5 14L27.5 6.5H33.5"
              stroke={APRICOT}
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M14 17H34L31.4 38C31.2 39.5 29.9 40.6 28.4 40.6H19.6C18.1 40.6 16.8 39.5 16.6 38L14 17Z"
              fill="#F6FBFD"
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M15.4 25C18.2 23.8 29.8 23.8 32.6 25L30.8 37.6C30.7 38.4 30 39 29.2 39H18.8C18 39 17.3 38.4 17.2 37.6L15.4 25Z"
              fill={WATER_MID}
              fillOpacity="0.72"
            />
            <rect
              x="12"
              y="13.5"
              width="24"
              height="4.4"
              rx="2.2"
              fill={CREAM}
              stroke={INK}
              strokeWidth="2"
            />
            <path d="M19.5 29V34.5" stroke="#FFFDF8" strokeWidth="2.1" strokeLinecap="round" opacity="0.88" />
          </>
        ) : (
          /* 水壺 */
          <>
            <rect
              x="18.5"
              y="6.5"
              width="11"
              height="5.5"
              rx="2.4"
              fill={APRICOT}
              stroke={INK}
              strokeWidth="2"
            />
            <path
              d="M18.5 12H29.5L32.5 17.5C33.5 19.2 34 21.1 34 23V35.5C34 38.5 31.5 41 28.5 41H19.5C16.5 41 14 38.5 14 35.5V23C14 21.1 14.5 19.2 15.5 17.5L18.5 12Z"
              fill="#F6FBFD"
              stroke={INK}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
            <path
              d="M15.8 22.5C19 21 29 21 32.2 22.5V35.2C32.2 37.4 30.4 39.2 28.2 39.2H19.8C17.6 39.2 15.8 37.4 15.8 35.2V22.5Z"
              fill={WATER_MID}
              fillOpacity="0.72"
            />
            <path d="M19 26.5V34" stroke="#FFFDF8" strokeWidth="2.2" strokeLinecap="round" opacity="0.9" />
          </>
        )}
      </svg>
    </span>
  );
}

/* 導覽列與設定圖示（統一溫潤茶墨筆觸） */

export function NavTodayIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.5C9.2 7.4 6 10.7 6 15C6 18.4 8.7 21 12 21C15.3 21 18 18.4 18 15C18 10.7 14.8 7.4 12 3.5Z"
        fill="currentColor"
        fillOpacity="0.16"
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
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="12" width="4" height="8" rx="2" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.9" />
      <rect x="10" y="7" width="4" height="13" rx="2" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.9" />
      <rect x="16" y="4" width="4" height="16" rx="2" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.9" />
    </svg>
  );
}

export function NavSettingsIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <ellipse cx="12" cy="15.5" rx="4.5" ry="3.6" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.9" />
      <circle cx="6.8" cy="10.2" r="1.65" fill="currentColor" />
      <circle cx="10.2" cy="7.5" r="1.65" fill="currentColor" />
      <circle cx="13.8" cy="7.5" r="1.65" fill="currentColor" />
      <circle cx="17.2" cy="10.2" r="1.65" fill="currentColor" />
    </svg>
  );
}

export function RecordDropIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 2.5C7.6 5.9 5 8.8 5 12.4C5 15.3 7.2 17.5 10 17.5C12.8 17.5 15 15.3 15 12.4C15 8.8 12.4 5.9 10 2.5Z"
        fill={WATER_MID}
        stroke={INK}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M8.2 12C8 13 8.1 13.9 8.6 14.7" stroke="#FFFDF8" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function ProfileIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.8" fill="#FBE9D7" stroke={INK} strokeWidth="2" />
      <path d="M5.5 19.2C6.4 15.8 8.9 14 12 14C15.1 14 17.6 15.8 18.5 19.2" stroke={INK} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function ReminderBellIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.5 14V11C6.5 7.9 9 5.5 12 5.5C15 5.5 17.5 7.9 17.5 11V14L19.5 16.8H4.5L6.5 14Z" fill="#FCF2D6" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M10 17.2C10.4 18.6 11.1 19.5 12 19.5C12.9 19.5 13.6 18.6 14 17.2" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <circle cx="12" cy="4.2" r="1.3" fill={APRICOT} />
    </svg>
  );
}

export function ContainersIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6.5 7.5H16.5L15.2 18.5C15 19.7 14 20.5 12.8 20.5H10.2C9 20.5 8 19.7 7.8 18.5L6.5 7.5Z" fill={WATER_LIGHT} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <path d="M16.5 10.5H18.5C19.6 10.5 20.5 11.4 20.5 12.5C20.5 13.6 19.6 14.5 18.5 14.5H16.2" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <path d="M8.5 13H14.5" stroke="#FFFDF8" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function LanguageIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4.5 6.5C4.5 5.4 5.4 4.5 6.5 4.5H17.5C18.6 4.5 19.5 5.4 19.5 6.5V14.5C19.5 15.6 18.6 16.5 17.5 16.5H10.5L6.5 20V16.5C5.4 16.5 4.5 15.6 4.5 14.5V6.5Z" fill={WATER_LIGHT} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="9.2" cy="10.5" r="1.1" fill={INK} />
      <circle cx="12" cy="10.5" r="1.1" fill={INK} />
      <circle cx="14.8" cy="10.5" r="1.1" fill={INK} />
    </svg>
  );
}

export function InstallPhoneIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="7" y="3.5" width="10" height="17" rx="3" fill="#FFFDF8" stroke={INK} strokeWidth="2" />
      <path d="M12 8V14M12 14L9.5 11.5M12 14L14.5 11.5" stroke={WATER_DEEP} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DataBoxIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4.5" y="6.5" width="15" height="13" rx="3.5" fill="#FBE9D7" stroke={INK} strokeWidth="2" />
      <path d="M4.5 11H19.5" stroke={INK} strokeWidth="2" />
      <circle cx="12" cy="15" r="1.7" fill={APRICOT} />
    </svg>
  );
}

export function InviteDeviceIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="6.5" width="11" height="14" rx="2.8" fill={WATER_LIGHT} stroke={INK} strokeWidth="2" />
      <path d="M9.5 11.5H19.5M19.5 11.5L16.8 8.8M19.5 11.5L16.8 14.2" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="9.5" cy="17.2" r="1.2" fill={APRICOT} />
    </svg>
  );
}
