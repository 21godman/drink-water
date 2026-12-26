import { useI18n } from "../../i18n";
import type { PwaStatus } from "../../usePwaStatus";
import { InstallPhoneIcon } from "../BrandIllustrations";

export type PwaInstallCardProps = Pick<
  PwaStatus,
  "canInstall" | "installMode" | "install"
>;

export default function PwaInstallCard({
  canInstall,
  installMode,
  install,
}: PwaInstallCardProps) {
  const { t } = useI18n();
  if (!canInstall) return null;

  const nativeInstall = installMode === "native";
  const description = nativeInstall
    ? t("install.nativeDescription")
    : installMode === "ios-safari"
      ? t("install.iosSafariDescription")
      : t("install.iosOtherDescription");

  return (
    <section
      className="settings-card install-card"
      aria-labelledby="install-title"
    >
      <div className="settings-heading">
        <span className="settings-icon" aria-hidden="true">
          <InstallPhoneIcon />
        </span>
        <div>
          <h2 id="install-title">{t("install.title")}</h2>
          <p>{t("install.subtitle")}</p>
        </div>
      </div>
      <div className="install-card-content">
        <p>{description}</p>
        {nativeInstall ? (
          <button
            className="secondary-button"
            type="button"
            onClick={() => void install()}
          >
            {t("install.button")}
          </button>
        ) : null}
      </div>
    </section>
  );
}
