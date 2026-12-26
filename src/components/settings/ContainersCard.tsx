import { useI18n } from "../../i18n";
import type { Container } from "../../types";
import { ContainersIcon, CuteVesselIcon } from "../BrandIllustrations";

export default function ContainersCard({
  containers,
  onAdd,
  onEdit,
}: {
  containers: readonly Container[];
  onAdd: () => void;
  onEdit: (container: Container) => void;
}) {
  const { t } = useI18n();

  return (
    <section className="settings-card" aria-labelledby="containers-title">
      <div className="settings-heading">
        <span className="settings-icon" aria-hidden="true">
          <ContainersIcon />
        </span>
        <div>
          <h2 id="containers-title">{t("settings.containersTitle")}</h2>
          <p>{t("settings.containersDescription")}</p>
        </div>
        <button className="small-add-button" type="button" onClick={onAdd}>
          {t("settings.add")}
        </button>
      </div>
      <ul className="settings-container-list">
        {containers.map((container, index) => (
          <li key={container.id}>
            <CuteVesselIcon variant={index % 4} size="sm" />
            <span>
              <strong>{container.name}</strong>
              <small>{container.volumeMl} mL</small>
            </span>
            <button
              className="text-button"
              type="button"
              onClick={() => onEdit(container)}
              aria-label={t("settings.editContainerAria", {
                name: container.name,
              })}
            >
              {t("settings.edit")}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
