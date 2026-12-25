import { useI18n } from "../i18n";
import BottomSheet from "./BottomSheet";
import { UpdateCat } from "./BrandIllustrations";

type UpdateDialogProps = {
  applyUpdate: () => Promise<void>;
};

/** Cannot be closed on purpose: updating is the only way to go on. */
export default function UpdateDialog({ applyUpdate }: UpdateDialogProps) {
  const { t } = useI18n();

  return (
    <BottomSheet
      className="update-dialog"
      role="alertdialog"
      dismissible={false}
      labelledBy="update-dialog-title"
      describedBy="update-dialog-description"
      onClose={() => undefined}
      header={
        <>
          <UpdateCat />
          <div className="sheet-heading">
            <h2 id="update-dialog-title">{t("pwa.updateTitle")}</h2>
          </div>
        </>
      }
    >
      <p id="update-dialog-description" className="confirmation-copy">
        {t("pwa.updateDescription")}
      </p>
      <button
        className="primary-button"
        type="button"
        onClick={() => void applyUpdate()}
      >
        {t("pwa.updateNow")}
      </button>
    </BottomSheet>
  );
}
