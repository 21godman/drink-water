import { useState, type Dispatch, type FormEvent } from "react";
import {
  createId,
  getRetentionBounds,
  isSameLocalDay,
  toDateTimeLocal,
} from "../appState";
import { useI18n } from "../i18n";
import type { AppAction, DrinkRecord } from "../types";

type EditProps = {
  mode?: "edit";
  record: DrinkRecord;
  defaultDate?: never;
  goalMl?: never;
  onClose: () => void;
  dispatch: Dispatch<AppAction>;
};

type CreateProps = {
  mode: "create";
  record?: never;
  defaultDate: Date;
  goalMl: number;
  onClose: () => void;
  dispatch: Dispatch<AppAction>;
};

type RecordDialogProps = EditProps | CreateProps;

function initialDateTime(props: RecordDialogProps): string {
  if (props.mode === "create") {
    const now = new Date();
    const target = new Date(props.defaultDate);
    if (isSameLocalDay(target.toISOString(), now)) {
      return toDateTimeLocal(now.toISOString());
    }
    target.setHours(12, 0, 0, 0);
    return toDateTimeLocal(target.toISOString());
  }
  return toDateTimeLocal(props.record.consumedAt);
}

export default function RecordDialog(props: RecordDialogProps) {
  const { onClose, dispatch } = props;
  const { t } = useI18n();
  const isCreate = props.mode === "create";
  const [amount, setAmount] = useState(
    isCreate ? "250" : String(props.record.amountMl),
  );
  const [consumedAt, setConsumedAt] = useState(() => initialDateTime(props));
  const [error, setError] = useState("");
  const retentionBounds = getRetentionBounds();
  const minDateTime = toDateTimeLocal(retentionBounds.earliest.toISOString());
  const maxDateTime = toDateTimeLocal(retentionBounds.latest.toISOString());

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedAmount = Number(amount);
    const parsedDate = new Date(consumedAt);
    if (
      !Number.isFinite(parsedAmount) ||
      parsedAmount <= 0 ||
      Number.isNaN(parsedDate.getTime())
    ) {
      setError(t("today.invalidRecord"));
      return;
    }
    if (
      parsedDate.getTime() < retentionBounds.earliest.getTime() ||
      parsedDate.getTime() > retentionBounds.latest.getTime()
    ) {
      setError(t("today.invalidTime"));
      return;
    }

    if (isCreate) {
      dispatch({
        type: "addRecord",
        record: {
          id: createId("record"),
          amountMl: parsedAmount,
          consumedAt: parsedDate.toISOString(),
          containerId: null,
          containerName: t("history.backfillContainerName"),
          isDemo: false,
          goalMlAtTime: props.goalMl,
        },
      });
    } else {
      dispatch({
        type: "updateRecord",
        record: {
          ...props.record,
          amountMl: parsedAmount,
          consumedAt: parsedDate.toISOString(),
        },
      });
    }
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
        aria-labelledby="record-dialog-title"
      >
        <div className="sheet-handle" aria-hidden="true" />
        <div className="sheet-heading">
          <div>
            <p className="overline">
              {isCreate ? t("history.backfillEyebrow") : t("today.editEyebrow")}
            </p>
            <h2 id="record-dialog-title">
              {isCreate ? t("history.backfillTitle") : props.record.containerName}
            </h2>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label={t("today.closeEdit")}
          >
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <label className="field">
            <span>{t("today.amount")}</span>
            <span className="input-frame input-with-unit">
              <input
                min="1"
                inputMode="numeric"
                type="number"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
              <small>mL</small>
            </span>
          </label>
          <label className="field">
            <span>{t("today.time")}</span>
            <span className="input-frame datetime-input-frame">
              <input
                min={minDateTime}
                max={maxDateTime}
                type="datetime-local"
                value={consumedAt}
                onChange={(event) => setConsumedAt(event.target.value)}
              />
            </span>
          </label>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="dialog-actions">
            {isCreate ? (
              <button
                className="secondary-button"
                type="button"
                onClick={onClose}
              >
                {t("common.cancel")}
              </button>
            ) : (
              <button
                className="danger-button"
                type="button"
                onClick={() => {
                  dispatch({ type: "deleteRecord", id: props.record.id });
                  onClose();
                }}
              >
                {t("today.deleteRecord")}
              </button>
            )}
            <button className="primary-button" type="submit">
              {isCreate ? t("history.backfillSubmit") : t("common.saveChanges")}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
