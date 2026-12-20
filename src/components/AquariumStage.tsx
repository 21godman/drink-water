import { useEffect, useRef, useState } from "react";
import { getCompanionById } from "../aquarium";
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

  return (
    <section
      className={`aquarium-stage zone-${activeZone}`}
      aria-label={t("aquarium.stageAria", {
        zone: t(`aquarium.zone.${activeZone}.name` as TranslationKey),
        count: equippedCompanions.length,
      })}
    >
      {/* 環境光束與極光層 */}
      <div className="aquarium-light-layer" aria-hidden="true">
        <span className="aquarium-ray ray-1" />
        <span className="aquarium-ray ray-2" />
        <span className="aquarium-ray ray-3" />
      </div>

      {/* 柔和上升水泡 */}
      <div className="aquarium-ambient-bubbles" aria-hidden="true">
        <span className="ambient-bubble b1" />
        <span className="ambient-bubble b2" />
        <span className="ambient-bubble b3" />
        <span className="ambient-bubble b4" />
        <span className="ambient-bubble b5" />
      </div>

      {/* 互動台詞氣泡 */}
      {bubble ? (
        <p key={bubble.key} className="aquarium-speech-bubble" role="status">
          {bubble.text}
        </p>
      ) : null}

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
          width={142}
          height={142}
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

      {/* 最多 4 隻已裝備的海洋頭套貓咪 */}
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
              width={92}
              height={92}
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

      {/* 手繪感海底沙丘與水草層 */}
      <svg
        className="aquarium-seabed"
        viewBox="0 0 420 72"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 44 C64 26 128 54 198 38 C268 22 342 50 420 34 L420 72 L0 72 Z"
          className="seabed-back"
        />
        <path
          d="M0 52 C80 42 145 64 236 48 C306 36 368 58 420 46 L420 72 L0 72 Z"
          className="seabed-front"
        />
        <path
          d="M34 58 C24 40 42 26 30 12"
          className="seabed-kelp"
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M52 60 C60 44 46 34 56 22"
          className="seabed-kelp-soft"
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <path
          d="M366 58 C378 38 358 26 372 10"
          className="seabed-kelp"
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <path
          d="M388 60 C380 44 394 34 384 22"
          className="seabed-kelp-soft"
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
        <circle cx="118" cy="59" r="3.5" className="seabed-pebble" />
        <circle cx="298" cy="58" r="4" className="seabed-pebble" />
      </svg>

      {/* 空水族箱提示 */}
      {equippedCompanions.length === 0 ? (
        <p className="aquarium-empty-hint">{t("aquarium.emptyStageHint")}</p>
      ) : (
        <p className="aquarium-tap-hint">{t("aquarium.tapHint")}</p>
      )}
    </section>
  );
}
