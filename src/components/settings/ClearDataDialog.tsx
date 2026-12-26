import { useState } from "react";
import { useI18n } from "../../i18n";
import { getErrorMessage } from "../../utils/platform";
import BottomSheet from "../BottomSheet";

export default function ClearDataDialog({
  onConfirm,
  onClose,
}: {
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [clearError, setClearError] = useState("");
  const [isClearing, setIsClearing] = useState(false);

  return (
    <BottomSheet
      className="confirmation-sheet"
      role="alertdialog"
      labelledBy="clear-data-title"
      describedBy="clear-data-description"
      dismissible={!isClearing}
      onClose={onClose}
      header={
        <div className="sheet-heading">
          <div>
            <p className="overline danger-overline">
              {t("settings.irreversible")}
            </p>
            <h2 id="clear-data-title">{t("settings.clearTitle")}</h2>
          </div>
          <button
            className="icon-button"
            disabled={isClearing}
            type="button"
            onClick={onClose}
            aria-label={t("settings.closeClear")}
          >
            ×
          </button>
        </div>
      }
    >
      <p id="clear-data-description" className="confirmation-copy">
        {t("settings.clearDescription")}
      </p>
      {clearError ? (
        <p className="form-error" role="alert">
          {clearError}
        </p>
      ) : null}
      <div className="confirmation-actions">
        <button
          className="secondary-button"
          disabled={isClearing}
          type="button"
          onClick={onClose}
        >
          {t("common.cancel")}
        </button>
        <button
          className="confirm-danger-button"
          disabled={isClearing}
          type="button"
          onClick={async () => {
            setIsClearing(true);
            setClearError("");
            try {
              await onConfirm();
              onClose();
            } catch (error) {
              setClearError(
                getErrorMessage(error, t("settings.clearFallback")),
              );
            } finally {
              setIsClearing(false);
            }
          }}
        >
          {isClearing ? t("settings.clearing") : t("settings.confirmClear")}
        </button>
      </div>
    </BottomSheet>
  );
}
