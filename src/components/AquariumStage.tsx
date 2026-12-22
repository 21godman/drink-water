import { useEffect, useRef, useState } from "react";
import { getCompanionById, getZoneById } from "../aquarium";
import { useI18n, type TranslationKey } from "../i18n";
import type { AquariumZoneId } from "../types";
import { CAT_MOOD_IMAGE, type CatMood } from "./BrandIllustrations";

type AquariumStageProps = {
  activeZone: AquariumZoneId;
  equippedCompanionIds: readonly string[];
  mood: CatMood;
};

type BubbleMessage = {
  key: number;
  speaker: "shark" | string;
  text: string;
};

function assetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}${relativePath}`;
}

export default function AquariumStage({
  activeZone,
  equippedCompanionIds,
  mood,
}: AquariumStageProps) {
  const { t } = useI18n();
  const [bubble, setBubble] = useState<BubbleMessage | null>(null);
  const [burstId, setBurstId] = useState<string | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);
  const burstTimerRef = useRef<number | null>(null);
  const seqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current);
      }
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  function triggerInteraction(speakerId: "shark" | string, text: string) {
    seqRef.current += 1;
    setBubble({ key: seqRef.current, speaker: speakerId, text });
    setBurstId(speakerId);

    if (bubbleTimerRef.current !== null) {
      window.clearTimeout(bubbleTimerRef.current);
    }
    bubbleTimerRef.current = window.setTimeout(() => setBubble(null), 3200);

    if (burstTimerRef.current !== null) {
      window.clearTimeout(burstTimerRef.current);
    }
    burstTimerRef.current = window.setTimeout(() => setBurstId(null), 700);
  }

  const equippedCompanions = equippedCompanionIds
    .map((id) => getCompanionById(id))
    .filter((companion): companion is NonNullable<typeof companion> =>
      Boolean(companion),
    );

  const sharkLines: TranslationKey[] = [
    "aquarium.sharkLine1",
    "aquarium.sharkLine2",
    "aquarium.sharkLine3",
  ];

  function handleSharkClick() {
    const nextLine = sharkLines[seqRef.current % sharkLines.length];
    triggerInteraction("shark", t(nextLine));
  }

  const zoneDef = getZoneById(activeZone);
  const backdropImage = zoneDef.backdropImage;

  return (
    <div className="aquarium-stage-wrap">
      <section
        className={`aquarium-stage zone-${activeZone}${backdropImage ? " has-backdrop" : ""}`}
        aria-label={t("aquarium.stageAria", {
          zone: t(`aquarium.zone.${activeZone}.name` as TranslationKey),
          count: equippedCompanions.length,
        })}
      >
        {/* 水彩海底場景背景圖（或過渡光束層） */}
        {backdropImage ? (
          <img
            className="aquarium-backdrop-img"
            src={assetUrl(backdropImage)}
            alt=""
            draggable={false}
            decoding="async"
          />
        ) : (
          <div className="aquarium-light-layer" aria-hidden="true">
            <span className="aquarium-ray ray-1" />
            <span className="aquarium-ray ray-2" />
            <span className="aquarium-ray ray-3" />
          </div>
        )}

        {/* 柔和上升水泡 */}
        <div className="aquarium-ambient-bubbles" aria-hidden="true">
          <span className="ambient-bubble b1" />
          <span className="ambient-bubble b2" />
          <span className="ambient-bubble b3" />
          <span className="ambient-bubble b4" />
          <span className="ambient-bubble b5" />
        </div>

        {/* 中央主角：水彩鯊魚貓 */}
        <button
          type="button"
          className={`aquarium-swimmer aquarium-hero-cat${burstId === "shark" ? " is-popping" : ""}`}
          onClick={handleSharkClick}
          aria-label={t("aquarium.tapSharkAria")}
        >
          <img
            src={assetUrl(CAT_MOOD_IMAGE[mood])}
            alt=""
            width={138}
            height={138}
            draggable={false}
            decoding="async"
          />
          {burstId === "shark" ? (
            <span className="tap-bubbles" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          ) : null}
        </button>

        {/* 最多 6 隻已裝備的海洋頭套貓咪 */}
        {equippedCompanions.map((companion, index) => {
          const companionName = t(
            `aquarium.companion.${companion.id}.name` as TranslationKey,
          );
          const companionQuote = t(
            `aquarium.companion.${companion.id}.quote` as TranslationKey,
          );
          const isPopping = burstId === companion.id;

          return (
            <button
              key={companion.id}
              type="button"
              className={`aquarium-swimmer aquarium-companion slot-${index}${isPopping ? " is-popping" : ""}`}
              onClick={() => triggerInteraction(companion.id, companionQuote)}
              aria-label={t("aquarium.tapCompanionAria", { name: companionName })}
            >
              <img
                src={assetUrl(companion.image)}
                alt=""
                width={94}
                height={94}
                draggable={false}
                decoding="async"
              />
              {isPopping ? (
                <span className="tap-bubbles" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              ) : null}
            </button>
          );
        })}

        {/* 無水彩背景圖時（翡翠海帶林過渡版）呈現多層手繪海帶林 SVG */}
        {!backdropImage ? (
          <svg
            className="aquarium-kelp-fallback"
            viewBox="0 0 420 326"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M20 326 C6 250 38 190 18 110 C6 65 24 30 16 0"
              fill="none"
              stroke="#276359"
              strokeWidth="16"
              strokeLinecap="round"
              opacity="0.72"
            />
            <path
              d="M48 326 C66 260 32 200 54 128 C66 86 44 50 56 18"
              fill="none"
              stroke="#3E8E7C"
              strokeWidth="12"
              strokeLinecap="round"
              opacity="0.78"
            />
            <path
              d="M78 326 C64 276 88 232 72 178"
              fill="none"
              stroke="#63B69E"
              strokeWidth="9"
              strokeLinecap="round"
              opacity="0.7"
            />
            <path
              d="M402 326 C414 252 382 188 400 108 C412 62 394 26 404 0"
              fill="none"
              stroke="#276359"
              strokeWidth="16"
              strokeLinecap="round"
              opacity="0.72"
            />
            <path
              d="M372 326 C356 262 388 202 366 130 C354 88 374 54 364 22"
              fill="none"
              stroke="#3E8E7C"
              strokeWidth="12"
              strokeLinecap="round"
              opacity="0.78"
            />
            <path
              d="M342 326 C354 276 332 234 348 184"
              fill="none"
              stroke="#63B69E"
              strokeWidth="9"
              strokeLinecap="round"
              opacity="0.7"
            />
            <path
              d="M0 288 C74 268 148 298 228 282 C304 266 364 294 420 278 L420 326 L0 326 Z"
              fill="#2E6B64"
              opacity="0.85"
            />
            <path
              d="M0 300 C84 288 156 312 246 296 C318 284 374 306 420 294 L420 326 L0 326 Z"
              fill="#3B7C74"
            />
          </svg>
        ) : null}
      </section>

      {/* 水族箱外部下方的互動說話氣泡／提示條 */}
      <div className="aquarium-caption-slot">
        {bubble ? (
          <p
            key={bubble.key}
            className="aquarium-caption-bubble is-speaking"
            role="status"
          >
            <span className="caption-bubble-dot" aria-hidden="true">
              ✦
            </span>
            {bubble.text}
          </p>
        ) : (
          <p className="aquarium-caption-bubble is-hint">
            {equippedCompanions.length === 0
              ? t("aquarium.emptyStageHint")
              : t("aquarium.tapHint")}
          </p>
        )}
      </div>
    </div>
  );
}
