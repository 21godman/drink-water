import { useI18n } from "../i18n";
import type { Container } from "../types";
import { CuteVesselIcon } from "./BrandIllustrations";

type QuickAddGridProps = {
  containers: Container[];
  splash: {
    key: number;
    containerId: string;
    amountMl: number;
  } | null;
  onQuickDrink: (containerId: string, containerName: string, volumeMl: number) => void;
  onOpenCustom: () => void;
};

export default function QuickAddGrid({
  containers,
  splash,
  onQuickDrink,
  onOpenCustom,
}: QuickAddGridProps) {
  const { t } = useI18n();

  return (
    <section className="content-section" aria-labelledby="quick-add-title">
      <div className="section-title-row">
        <div>
          <p className="overline">{t("today.quickEyebrow")}</p>
          <h2 id="quick-add-title">{t("today.quickTitle")}</h2>
        </div>
        <span className="section-note">{t("today.quickHint")}</span>
      </div>

      <div
        className={`container-grid${containers.length === 1 ? " single-item" : ""}`}
      >
        {containers.map((container, index) => (
          <button
            aria-label={t("today.addAria", {
              name: container.name,
              amount: container.volumeMl,
            })}
            className="container-button"
            key={container.id}
            onClick={() =>
              onQuickDrink(container.id, container.name, container.volumeMl)
            }
            type="button"
          >
            <CuteVesselIcon variant={index % 4} size="md" />
            <span className="container-button-text">
              <strong>{container.name}</strong>
              <small>{container.volumeMl} mL</small>
            </span>
            <span className="container-plus" aria-hidden="true">
              ＋
            </span>
            {splash?.containerId === container.id ? (
              <span
                key={splash.key}
                className="drink-splash-bubble"
                aria-hidden="true"
              >
                +{splash.amountMl} mL
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <button
        className="custom-add-button"
        type="button"
        onClick={onOpenCustom}
      >
        <span aria-hidden="true">＋</span>
        {t("today.customAdd")}
      </button>
    </section>
  );
}
