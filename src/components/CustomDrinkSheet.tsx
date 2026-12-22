import { useState, type FormEvent } from "react";
import { useI18n } from "../i18n";

const QUICK_CUSTOM_PRESETS = [150, 250, 350, 500] as const;

type CustomDrinkSheetProps = {
  onClose: () => void;
  onAdd: (amountMl: number) => void;
};

export default function CustomDrinkSheet({
  onClose,
  onAdd,
}: CustomDrinkSheetProps) {
  const { t } = useI18n();
  const [amount, setAmount] = useState("250");
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const amountMl = Math.round(Number(amount));
    if (!Number.isFinite(amountMl) || amountMl < 1) {
      setError(t("today.customInvalid"));
      return;
    }
    onAdd(amountMl);
    onClose();
  }

  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="bottom-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="custom-drink-title"
      >
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-heading">
          <div>
            <p className="overline">{t("today.customEyebrow")}</p>
            <h2 id="custom-drink-title">{t("today.customTitle")}</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label={t("today.customClose")}
          >
            ×
          </button>
        </div>

        <div className="custom-presets">
          <p className="custom-presets-label">{t("today.customPresetHint")}</p>
          <div className="chip-row">
            {QUICK_CUSTOM_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`preset-chip${Number(amount) === preset ? " selected" : ""}`}
                onClick={() => {
                  setAmount(String(preset));
                  setError("");
                }}
              >
                {preset} mL
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span>{t("today.customLabel")}</span>
            <span className="input-frame input-with-unit">
              <input
                min="1"
                inputMode="numeric"
                type="number"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  setError("");
                }}
              />
              <small>mL</small>
            </span>
          </label>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="dialog-actions">
            <button
              className="secondary-button"
              type="button"
              onClick={onClose}
            >
              {t("common.cancel")}
            </button>
            <button className="primary-button" type="submit">
              {t("today.customSubmit")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
