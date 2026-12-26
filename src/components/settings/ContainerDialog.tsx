import { useState, type Dispatch, type FormEvent } from "react";
import { createId } from "../../appState";
import { useI18n } from "../../i18n";
import type { AppAction, Container } from "../../types";
import { parsePositiveNumber } from "../../utils/validation";
import BottomSheet from "../BottomSheet";

export default function ContainerDialog({
  container,
  canDelete,
  dispatch,
  onClose,
}: {
  container: Container | null;
  canDelete: boolean;
  dispatch: Dispatch<AppAction>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(container?.name ?? "");
  const [volume, setVolume] = useState(
    container ? String(container.volumeMl) : "",
  );
  const [error, setError] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedVolume = parsePositiveNumber(volume);
    if (!name.trim() || parsedVolume === null) {
      setError(t("container.invalid"));
      return;
    }

    dispatch(
      container
        ? {
            type: "updateContainer",
            container: {
              ...container,
              name: name.trim(),
              volumeMl: parsedVolume,
            },
          }
        : {
            type: "addContainer",
            container: {
              id: createId("container"),
              name: name.trim(),
              volumeMl: parsedVolume,
            },
          },
    );
    onClose();
  }

  return (
    <BottomSheet
      labelledBy="container-dialog-title"
      onClose={onClose}
      header={
        <div className="sheet-heading">
          <div>
            <p className="overline">{t("container.eyebrow")}</p>
            <h2 id="container-dialog-title">
              {container ? t("container.editTitle") : t("container.addTitle")}
            </h2>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={onClose}
            aria-label={t("container.close")}
          >
            ×
          </button>
        </div>
      }
    >
      <form onSubmit={handleSubmit}>
        <label className="field">
          <span>{t("container.name")}</span>
          <input
            type="text"
            value={name}
            placeholder={t("container.example")}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label className="field">
          <span>{t("container.capacity")}</span>
          <span className="input-with-unit">
            <input
              min="1"
              inputMode="numeric"
              type="number"
              value={volume}
              placeholder="350"
              onChange={(event) => setVolume(event.target.value)}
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
          {container ? (
            <button
              className="danger-button"
              disabled={!canDelete}
              title={!canDelete ? t("container.addFirstTitle") : undefined}
              type="button"
              onClick={() => {
                dispatch({ type: "deleteContainer", id: container.id });
                onClose();
              }}
            >
              {t("container.delete")}
            </button>
          ) : (
            <span />
          )}
          <button className="primary-button" type="submit">
            {container ? t("common.saveChanges") : t("container.add")}
          </button>
        </div>
        {container && !canDelete ? (
          <p className="last-container-note">{t("container.keepOne")}</p>
        ) : null}
      </form>
    </BottomSheet>
  );
}
