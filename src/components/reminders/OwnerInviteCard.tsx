import { useState } from "react";
import type { CloudReminders } from "../../cloudTypes";
import { useI18n } from "../../i18n";
import { copyTextToClipboard, getErrorMessage } from "../../utils/platform";
import { InviteDeviceIcon } from "../BrandIllustrations";

export default function OwnerInviteCard({
  cloud,
}: {
  cloud: Pick<
    CloudReminders,
    | "configured"
    | "loading"
    | "busy"
    | "membershipRole"
    | "generatedInvite"
    | "createInvite"
    | "clearGeneratedInvite"
  >;
}) {
  const { locale, t } = useI18n();
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  if (!cloud.configured || cloud.loading || cloud.membershipRole !== "owner") {
    return null;
  }

  async function createInvite() {
    setMessage("");
    setMessageIsError(false);
    try {
      await cloud.createInvite();
    } catch (error) {
      setMessage(getErrorMessage(error, t("cloud.createFailed")));
      setMessageIsError(true);
    }
  }

  async function copyInvite() {
    if (!cloud.generatedInvite) return;
    const copied = await copyTextToClipboard(cloud.generatedInvite.code);
    if (copied) {
      setMessage(t("reminder.inviteCopied"));
      setMessageIsError(false);
    } else {
      setMessage(t("reminder.copyFailed"));
      setMessageIsError(true);
    }
  }

  function closeInvite() {
    setMessage("");
    setMessageIsError(false);
    cloud.clearGeneratedInvite();
  }

  return (
    <section
      className="settings-card owner-invite-card"
      aria-labelledby="invite-devices-title"
    >
      <div className="settings-heading">
        <span className="settings-icon" aria-hidden="true">
          <InviteDeviceIcon />
        </span>
        <div>
          <h2 id="invite-devices-title">{t("reminder.inviteOthers")}</h2>
          <p>{t("reminder.inviteExpiry")}</p>
        </div>
      </div>

      <button
        className="secondary-button full-width-button"
        disabled={cloud.busy}
        type="button"
        onClick={() => void createInvite()}
      >
        {cloud.busy ? t("reminder.processing") : t("reminder.createInvite")}
      </button>

      {message && !cloud.generatedInvite ? (
        <p
          className={messageIsError ? "form-error" : "success-message"}
          role={messageIsError ? "alert" : "status"}
        >
          {message}
        </p>
      ) : null}

      {cloud.generatedInvite ? (
        <div
          className="invite-code-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="generated-invite-title"
        >
          <div>
            <p className="overline">{t("reminder.once")}</p>
            <h3 id="generated-invite-title">{t("reminder.newInvite")}</h3>
            <code>{cloud.generatedInvite.code}</code>
            <p>
              {t("reminder.expires", {
                time: new Date(cloud.generatedInvite.expiresAt).toLocaleString(
                  locale,
                ),
              })}
            </p>
            {message ? (
              <p
                className={messageIsError ? "form-error" : "success-message"}
                role={messageIsError ? "alert" : "status"}
              >
                {message}
              </p>
            ) : null}
            <div className="dialog-actions">
              <button
                className="secondary-button"
                type="button"
                onClick={() => void copyInvite()}
              >
                {t("reminder.copy")}
              </button>
              <button
                className="primary-button"
                type="button"
                onClick={closeInvite}
              >
                {t("reminder.done")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
