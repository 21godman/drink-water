import { useId } from "react";

export type CatMood =
  | "thirsty"
  | "sipping"
  | "happy"
  | "drinking"
  | "celebrating";

const STROKE = "#4A4440";
const CREAM_FUR = "#FFF9F0";
const ORANGE_PATCH = "#F6A962";
const ORANGE_PATCH_DEEP = "#E98D46";
const BLUSH = "#FFA3B5";
const SKY_LIGHT = "#AEE9FC";
const SKY_MID = "#79D7F7";
const SKY_DEEP = "#2FA6D6";

export function CatDropLogo({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `cat-drop-grad-${uid}`;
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
            x1="16"
            y1="10"
            x2="48"
            y2="58"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor={SKY_LIGHT} />
            <stop offset="55%" stopColor={SKY_MID} />
            <stop offset="100%" stopColor={SKY_DEEP} />
          </linearGradient>
        </defs>
        {/* Cat ears peeking from water drop */}
        <path
          d="M19 25L15 11.5C14.5 9.8 16.4 8.5 17.9 9.5L27 15.5"
          fill={SKY_MID}
          stroke={STROKE}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M45 25L49 11.5C49.5 9.8 47.6 8.5 46.1 9.5L37 15.5"
          fill={SKY_MID}
          stroke={STROKE}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M19.5 20.5L17.5 13.8L23.5 17.2Z"
          fill={BLUSH}
        />
        <path
          d="M44.5 20.5L46.5 13.8L40.5 17.2Z"
          fill={BLUSH}
        />
        {/* Water drop body */}
        <path
          d="M32 10C24 20.5 15 29.5 15 41.5C15 51.2 22.6 58 32 58C41.4 58 49 51.2 49 41.5C49 29.5 40 20.5 32 10Z"
          fill={`url(#${gradId})`}
          stroke={STROKE}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        {/* Glossy highlight */}
        <path
          d="M22.5 34C21.2 37.2 21 40.5 22 44"
          stroke="#FFFFFF"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.72"
        />
        {/* Cute cat face */}
        <circle cx="26" cy="39.5" r="2.2" fill={STROKE} />
        <circle cx="38" cy="39.5" r="2.2" fill={STROKE} />
        <circle cx="25.3" cy="38.8" r="0.7" fill="#FFFFFF" />
        <circle cx="37.3" cy="38.8" r="0.7" fill="#FFFFFF" />
        <ellipse cx="21.8" cy="43.2" rx="3" ry="1.8" fill={BLUSH} opacity="0.88" />
        <ellipse cx="42.2" cy="43.2" rx="3" ry="1.8" fill={BLUSH} opacity="0.88" />
        <path
          d="M28.8 43.2C29.6 44.6 31.2 44.6 32 43.3C32.8 44.6 34.4 44.6 35.2 43.2"
          stroke={STROKE}
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polygon points="32,41.6 30.8,40.4 33.2,40.4" fill="#FF89A3" />
      </svg>
    </span>
  );
}

function CatFace({ mood }: { mood: CatMood }) {
  return (
    <g>
      {/* Ears */}
      <path
        d="M66 64L59 38C58 34.5 62 32 65 34.2L84 48"
        fill={CREAM_FUR}
        stroke={STROKE}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M134 64L141 38C142 34.5 138 32 135 34.2L116 48"
        fill={ORANGE_PATCH}
        stroke={STROKE}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path d="M67 57L63.5 41.5L77 51Z" fill={BLUSH} opacity="0.85" />
      <path d="M133 57L136.5 41.5L123 51Z" fill={BLUSH} opacity="0.85" />

      {/* Plump round cat head & shoulders */}
      <path
        d="M54 114C54 84 72 47 100 47C128 47 146 84 146 114C146 135 129 148 100 148C71 148 54 135 54 114Z"
        fill={CREAM_FUR}
        stroke={STROKE}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Orange tabby forehead & right-ear patch */}
      <path
        d="M106 47.6C125 49.5 139.5 66.5 144 92C133 93 122 86 116 76C110 66 104 56 106 47.6Z"
        fill={ORANGE_PATCH}
      />
      <path
        d="M93 48.5L96 58M100 47.5L100 60M107 48.5L104 58"
        stroke={ORANGE_PATCH_DEEP}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      {/* Re-stroke head outline cleanly over patch */}
      <path
        d="M54 114C54 84 72 47 100 47C128 47 146 84 146 114C146 135 129 148 100 148C71 148 54 135 54 114Z"
        fill="none"
        stroke={STROKE}
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Cheeks */}
      <ellipse
        cx="72"
        cy="104"
        rx="8.5"
        ry="5"
        fill={BLUSH}
        opacity={mood === "happy" || mood === "drinking" || mood === "celebrating" ? 0.9 : 0.58}
      />
      <ellipse
        cx="128"
        cy="104"
        rx="8.5"
        ry="5"
        fill={BLUSH}
        opacity={mood === "happy" || mood === "drinking" || mood === "celebrating" ? 0.9 : 0.58}
      />

      {/* Whiskers */}
      <path
        d="M47 94L62 96M45 103L61 103M153 94L138 96M155 103L139 103"
        stroke={STROKE}
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.7"
      />

      {/* Eyes by mood */}
      {mood === "thirsty" ? (
        <>
          <path
            d="M74 91C76.5 94 82.5 94 85 91"
            stroke={STROKE}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M115 91C117.5 94 123.5 94 126 91"
            stroke={STROKE}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M95 106C97.5 103.5 102.5 103.5 105 106"
            stroke={STROKE}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </>
      ) : mood === "drinking" ? (
        <>
          <path
            d="M73 86L83 91L73 96"
            stroke={STROKE}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M127 86L117 91L127 96"
            stroke={STROKE}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <ellipse cx="100" cy="107" rx="4.5" ry="5.5" fill="#FF89A3" stroke={STROKE} strokeWidth="2.2" />
        </>
      ) : mood === "happy" ? (
        <>
          <path
            d="M73 92C76 86.5 83 86.5 86 92"
            stroke={STROKE}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M114 92C117 86.5 124 86.5 127 92"
            stroke={STROKE}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d="M92 104C94 108 98 108 100 104.5C102 108 106 108 108 104"
            stroke={STROKE}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : mood === "celebrating" ? (
        <>
          {/* Sparkle eyes */}
          <circle cx="80" cy="90" r="5.5" fill={STROKE} />
          <circle cx="120" cy="90" r="5.5" fill={STROKE} />
          <path d="M78 88L80 85L82 88L85 90L82 92L80 95L78 92L75 90Z" fill="#FFF7D6" />
          <path d="M118 88L120 85L122 88L125 90L122 92L120 95L118 92L115 90Z" fill="#FFF7D6" />
          <path
            d="M91 103C93.5 108 98 108 100 104C102 108 106.5 108 109 103"
            stroke={STROKE}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Cute tiny golden crown */}
          <path
            d="M84 44L88 28L96 36L100 25L104 36L112 28L116 44Z"
            fill="#FFD45A"
            stroke={STROKE}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
        </>
      ) : (
        /* sipping */
        <>
          <circle cx="80" cy="90" r="4.8" fill={STROKE} />
          <circle cx="120" cy="90" r="4.8" fill={STROKE} />
          <circle cx="78.3" cy="88.3" r="1.7" fill="#FFFFFF" />
          <circle cx="118.3" cy="88.3" r="1.7" fill="#FFFFFF" />
          <path
            d="M93 104C95 107.2 98.2 107.2 100 104.2C101.8 107.2 105 107.2 107 104"
            stroke={STROKE}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}

      {/* Pink nose */}
      <polygon points="100,99.5 97,96.2 103,96.2" fill="#FF89A3" />

      {/* Tiny paws hugging the water bowl rim */}
      <ellipse
        cx="72"
        cy="141"
        rx="11"
        ry="8"
        fill={CREAM_FUR}
        stroke={STROKE}
        strokeWidth="3"
      />
      <ellipse
        cx="128"
        cy="141"
        rx="11"
        ry="8"
        fill={CREAM_FUR}
        stroke={STROKE}
        strokeWidth="3"
      />
      <circle cx="72" cy="142" r="2.8" fill={BLUSH} opacity="0.8" />
      <circle cx="128" cy="142" r="2.8" fill={BLUSH} opacity="0.8" />
    </g>
  );
}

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
  const uid = useId().replace(/:/g, "");
  const clipId = `water-bowl-clip-${uid}`;
  const waveGradBack = `wave-back-${uid}`;
  const waveGradFront = `wave-front-${uid}`;

  // Visual water level inside the 168px diameter circle (y=16..184)
  // 0% shows a gentle bottom pool (~12%), 100% fills up nicely (~88%)
  const clamped = Math.max(0, Math.min(cappedPercentage, 100));
  const waterSurfaceY = 176 - (clamped / 100) * 124;

  return (
    <div
      className={`hydration-cat-stage mood-${mood}${celebrateBurst ? " celebrate-burst" : ""}`}
      aria-hidden="true"
    >
      <svg className="hydration-cat-svg" viewBox="0 0 200 212" fill="none">
        <defs>
          <clipPath id={clipId}>
            <circle cx="100" cy="108" r="82" />
          </clipPath>
          <linearGradient id={waveGradBack} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#A9ECFF" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#58C7EE" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id={waveGradFront} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6FD4F6" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#2FA6D6" stopOpacity="0.98" />
          </linearGradient>
        </defs>

        {/* Soft glow behind orb */}
        <circle cx="100" cy="108" r="89" fill="#FFFFFF" opacity="0.55" />

        {/* Glass orb interior */}
        <circle
          cx="100"
          cy="108"
          r="82"
          fill="#F4FBFE"
          stroke="#BCE8F9"
          strokeWidth="4"
        />

        {/* Animated water waves clipped inside orb */}
        <g clipPath={`url(#${clipId})`}>
          {/* Back wave */}
          <g
            className="water-wave-shift-slow"
            style={{ transform: `translateY(${waterSurfaceY - 4}px)` }}
          >
            <path
              d="M-120 12 Q -90 2 -60 12 T 0 12 T 60 12 T 120 12 T 180 12 T 240 12 T 300 12 L 300 190 L -120 190 Z"
              fill={`url(#${waveGradBack})`}
            />
          </g>

          {/* Cat peeking/bobbing with water */}
          <g className="cat-character-bob">
            <CatFace mood={mood} />
          </g>

          {/* Front translucent wave lapping near paws */}
          <g
            className="water-wave-shift-fast"
            style={{ transform: `translateY(${Math.max(waterSurfaceY + 10, 126)}px)` }}
          >
            <path
              d="M-120 10 Q -95 19 -70 10 T -20 10 T 30 10 T 80 10 T 130 10 T 180 10 T 230 10 T 280 10 L 280 190 L -120 190 Z"
              fill={`url(#${waveGradFront})`}
              opacity="0.72"
            />
          </g>

          {/* Floating bubbles when hydrated */}
          {clamped > 0 ? (
            <g className="water-bubbles" fill="#FFFFFF" opacity="0.65">
              <circle cx="46" cy="158" r="3.5" />
              <circle cx="152" cy="148" r="4.5" />
              <circle cx="138" cy="168" r="2.6" />
            </g>
          ) : null}
        </g>

        {/* Glass highlight arc */}
        <path
          d="M37 78C43 56 60 40 82 35"
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeLinecap="round"
          opacity="0.8"
        />

        {/* Mood reaction particles */}
        {mood === "drinking" ? (
          <g className="cat-particles">
            <path
              d="M168 50C168 45.5 174 43 177 47C180 43 186 45.5 186 50C186 56.5 177 62 177 62C177 62 168 56.5 168 50Z"
              fill="#FF7FA2"
            />
            <circle cx="28" cy="54" r="4" fill="#79D7F7" />
            <circle cx="20" cy="68" r="2.8" fill="#FFD45A" />
          </g>
        ) : null}

        {mood === "celebrating" || celebrateBurst ? (
          <g className="cat-particles">
            <path
              d="M26 36L29 43L36 46L29 49L26 56L23 49L16 46L23 43Z"
              fill="#FFD45A"
            />
            <path
              d="M174 44L176.5 49.5L182 52L176.5 54.5L174 60L171.5 54.5L166 52L171.5 49.5Z"
              fill="#FFD45A"
            />
            <path
              d="M162 24C162 21 166 19.5 168 22C170 19.5 174 21 174 24C174 28.5 168 32 168 32C168 32 162 28.5 162 24Z"
              fill="#FF7FA2"
            />
          </g>
        ) : null}

        {/* Outer ring frame */}
        <circle
          cx="100"
          cy="108"
          r="82"
          stroke={mood === "celebrating" ? "#FFD45A" : "#FFFFFF"}
          strokeWidth="4.5"
        />
      </svg>

      <div className="hydration-gauge-badge">
        <strong>{percentage}%</strong>
        <span>{goalLabel}</span>
      </div>
    </div>
  );
}

export function OnboardingCatBanner() {
  return (
    <div className="onboarding-cat-banner" aria-hidden="true">
      <svg width="112" height="86" viewBox="0 0 112 86" fill="none">
        {/* Soft mint-sky puddle */}
        <ellipse cx="56" cy="74" rx="44" ry="8" fill="#DDF4FE" />
        {/* Cute waving cat */}
        <path
          d="M32 34L27 16C26.5 14 29 12.5 31 14L43 23"
          fill={CREAM_FUR}
          stroke={STROKE}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path
          d="M72 34L77 16C77.5 14 75 12.5 73 14L61 23"
          fill={ORANGE_PATCH}
          stroke={STROKE}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path d="M33 29L30.5 19L39 25Z" fill={BLUSH} opacity="0.85" />
        <path d="M71 29L73.5 19L65 25Z" fill={BLUSH} opacity="0.85" />
        <path
          d="M26 52C26 34 37 21 52 21C67 21 78 34 78 52C78 65 67 73 52 73C37 73 26 65 26 52Z"
          fill={CREAM_FUR}
          stroke={STROKE}
          strokeWidth="2.6"
        />
        <path
          d="M55 21.5C66 23 74.5 32 77 45C70 46 63 42 59 35C56 30 53 25 55 21.5Z"
          fill={ORANGE_PATCH}
        />
        <path
          d="M26 52C26 34 37 21 52 21C67 21 78 34 78 52C78 65 67 73 52 73C37 73 26 65 26 52Z"
          fill="none"
          stroke={STROKE}
          strokeWidth="2.6"
        />
        <circle cx="42" cy="45" r="2.7" fill={STROKE} />
        <circle cx="62" cy="45" r="2.7" fill={STROKE} />
        <circle cx="41" cy="44" r="0.9" fill="#FFFFFF" />
        <circle cx="61" cy="44" r="0.9" fill="#FFFFFF" />
        <ellipse cx="36" cy="52" rx="4.5" ry="2.6" fill={BLUSH} opacity="0.85" />
        <ellipse cx="68" cy="52" rx="4.5" ry="2.6" fill={BLUSH} opacity="0.85" />
        <path
          d="M47 52C48.5 54.5 50.8 54.5 52 52.3C53.2 54.5 55.5 54.5 57 52"
          stroke={STROKE}
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Little cup next to cat */}
        <path
          d="M82 50H98L95.5 70C95.2 72 93.5 73 91.5 73H88.5C86.5 73 84.8 72 84.5 70L82 50Z"
          fill="#FFFFFF"
          stroke={STROKE}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M84 57H96L94.6 69.5H85.4Z" fill={SKY_MID} />
        <path
          d="M90 50L93 41"
          stroke={ORANGE_PATCH}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

export function EmptyStateCat() {
  return (
    <div className="empty-cat-illustration" aria-hidden="true">
      <svg width="96" height="82" viewBox="0 0 96 82" fill="none">
        <ellipse cx="48" cy="70" rx="34" ry="7" fill="#E3F4FC" />
        {/* Empty glass waiting */}
        <path
          d="M58 38H76L73 65C72.7 67 71 68.5 69 68.5H65C63 68.5 61.3 67 61 65L58 38Z"
          fill="#FFFFFF"
          stroke={STROKE}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path d="M60 58H74L73 65H61Z" fill="#CFEFFC" />
        {/* Curious cat peeking beside the glass */}
        <path
          d="M24 36L20 20C19.6 18.2 21.8 17 23.4 18.2L33 25"
          fill={CREAM_FUR}
          stroke={STROKE}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M52 36L56 20C56.4 18.2 54.2 17 52.6 18.2L43 25"
          fill={ORANGE_PATCH}
          stroke={STROKE}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle
          cx="38"
          cy="48"
          r="20"
          fill={CREAM_FUR}
          stroke={STROKE}
          strokeWidth="2.4"
        />
        <circle cx="31" cy="46" r="2.3" fill={STROKE} />
        <circle cx="45" cy="46" r="2.3" fill={STROKE} />
        <ellipse cx="26" cy="52" rx="3.8" ry="2.2" fill={BLUSH} opacity="0.8" />
        <ellipse cx="50" cy="52" rx="3.8" ry="2.2" fill={BLUSH} opacity="0.8" />
        <path
          d="M35 53C36.5 51.5 39.5 51.5 41 53"
          stroke={STROKE}
          strokeWidth="2"
          strokeLinecap="round"
        />
        {/* Question/water drop bubble */}
        <path
          d="M67 20C64.5 24 62 27 62 30.5C62 33.5 64.2 35.5 67 35.5C69.8 35.5 72 33.5 72 30.5C72 27 69.5 24 67 20Z"
          fill={SKY_MID}
          stroke={STROKE}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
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
  const px = size === "sm" ? 34 : 52;

  if (kind === 0) {
    // Cat-ear mug
    return (
      <svg
        className={`cute-vessel cute-vessel-${size}`}
        width={px}
        height={px}
        viewBox="0 0 56 56"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M41 25H45.5C48.5 25 50.5 27.2 50.5 30.5C50.5 33.8 48.5 36 45.5 36H41"
          stroke={STROKE}
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M12 18L15 10.5L21 16.5H35L41 10.5L44 18V38C44 43.5 39.5 48 34 48H22C16.5 48 12 43.5 12 38V18Z"
          fill={CREAM_FUR}
          stroke={STROKE}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path d="M14.5 27H41.5V38C41.5 42.1 38.1 45.5 34 45.5H22C17.9 45.5 14.5 42.1 14.5 38V27Z" fill={SKY_MID} />
        <circle cx="22.5" cy="34" r="1.8" fill={STROKE} />
        <circle cx="33.5" cy="34" r="1.8" fill={STROKE} />
        <path d="M25.5 37.2C26.7 38.7 29.3 38.7 30.5 37.2" stroke={STROKE} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }

  if (kind === 1) {
    // Cat paw glass
    return (
      <svg
        className={`cute-vessel cute-vessel-${size}`}
        width={px}
        height={px}
        viewBox="0 0 56 56"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M15 12H41L38 44C37.6 46.8 35.3 49 32.5 49H23.5C20.7 49 18.4 46.8 18 44L15 12Z"
          fill="#FFFFFF"
          stroke={STROKE}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path
          d="M17.2 25H38.8L36.5 43.5C36.3 45.2 34.8 46.5 33 46.5H23C21.2 46.5 19.7 45.2 19.5 43.5L17.2 25Z"
          fill={SKY_LIGHT}
        />
        {/* Tiny paw print */}
        <circle cx="28" cy="37.5" r="3.2" fill="#FFFFFF" />
        <circle cx="23.5" cy="32.5" r="1.6" fill="#FFFFFF" />
        <circle cx="28" cy="31" r="1.6" fill="#FFFFFF" />
        <circle cx="32.5" cy="32.5" r="1.6" fill="#FFFFFF" />
      </svg>
    );
  }

  if (kind === 2) {
    // Cat tumbler with straw
    return (
      <svg
        className={`cute-vessel cute-vessel-${size}`}
        width={px}
        height={px}
        viewBox="0 0 56 56"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M28 16L33 6L38 7"
          stroke={ORANGE_PATCH}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16 17H40L37 45C36.7 47.2 34.8 49 32.5 49H23.5C21.2 49 19.3 47.2 19 45L16 17Z"
          fill="#FFFDF9"
          stroke={STROKE}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path
          d="M18.2 27H37.8L35.4 44.5C35.2 45.8 34 46.7 32.6 46.7H23.4C22 46.7 20.8 45.8 20.6 44.5L18.2 27Z"
          fill="#85DEFA"
        />
        <rect x="14" y="14.5" width="28" height="5" rx="2.5" fill={BLUSH} stroke={STROKE} strokeWidth="2.4" />
        <circle cx="24" cy="35" r="1.6" fill={STROKE} />
        <circle cx="32" cy="35" r="1.6" fill={STROKE} />
        <path d="M26 37.8C27 39 29 39 30 37.8" stroke={STROKE} strokeWidth="1.9" strokeLinecap="round" />
      </svg>
    );
  }

  // Fishy water bottle
  return (
    <svg
      className={`cute-vessel cute-vessel-${size}`}
      width={px}
      height={px}
      viewBox="0 0 56 56"
      fill="none"
      aria-hidden="true"
    >
      <rect x="22" y="7" width="12" height="6" rx="2.5" fill={ORANGE_PATCH} stroke={STROKE} strokeWidth="2.4" />
      <path
        d="M21 13H35L39 21V43C39 46.3 36.3 49 33 49H23C19.7 49 17 46.3 17 43V21L21 13Z"
        fill="#FFFFFF"
        stroke={STROKE}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M19.2 26H36.8V42.8C36.8 45 35 46.8 32.8 46.8H23.2C21 46.8 19.2 45 19.2 42.8V26Z"
        fill={SKY_MID}
      />
      {/* Cute little fish inside bottle */}
      <ellipse cx="29" cy="36.5" rx="4.5" ry="2.8" fill="#FFFFFF" />
      <path d="M24.5 36.5L21.5 34V39Z" fill="#FFFFFF" />
    </svg>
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
      <circle cx="10" cy="14.5" r="1" fill="currentColor" />
      <circle cx="14" cy="14.5" r="1" fill="currentColor" />
      <path d="M10.5 17C11.2 17.8 12.8 17.8 13.5 17" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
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
      {/* Cute cat paw settings icon */}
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
        stroke={STROKE}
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
      <path d="M5 10L4 5.5L8.2 7.8H15.8L20 5.5L19 10C19.6 11.2 20 12.6 20 14C20 18 16.4 20.5 12 20.5C7.6 20.5 4 18 4 14C4 12.6 4.4 11.2 5 10Z" fill="#FFF9F0" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="9.2" cy="13.5" r="1.2" fill={STROKE} />
      <circle cx="14.8" cy="13.5" r="1.2" fill={STROKE} />
      <path d="M10.5 16.3C11.3 17.2 12.7 17.2 13.5 16.3" stroke={STROKE} strokeWidth="1.7" strokeLinecap="round" />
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
