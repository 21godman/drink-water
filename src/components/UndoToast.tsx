import { useI18n } from "../i18n";

type UndoToastProps = {
  containerName: string;
  amountMl: number;
  onUndo: () => void;
};

export default function UndoToast({
  containerName,
  amountMl,
  onUndo,
}: UndoToastProps) {
  const { t } = useI18n();

  return (
    <aside className="undo-toast" role="status" aria-live="polite">
      <span className="undo-toast-text">
        {t("today.undoLogged", {
          name: containerName,
          amount: amountMl,
        })}
      </span>
      <button
        className="undo-toast-button"
        type="button"
        onClick={onUndo}
      >
        {t("today.undoAction")}
      </button>
    </aside>
  );
}
