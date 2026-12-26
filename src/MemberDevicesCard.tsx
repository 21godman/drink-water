import { useState } from "react";
import type { CloudReminders, MemberDevice } from "./cloudTypes";
import { InviteDeviceIcon } from "./components/BrandIllustrations";
import { useI18n } from "./i18n";
import { getErrorMessage } from "./utils/platform";

function deviceName(pushHost: string | null): string | null {
  if (!pushHost) return null;
  if (pushHost.endsWith(".push.apple.com")) return "Apple";
  if (pushHost.endsWith(".notify.windows.com")) return "Windows";
  if (pushHost.endsWith(".mozilla.com")) return "Firefox";
  if (pushHost === "fcm.googleapis.com") return "Android / Chrome";
  return null;
}

export default function MemberDevicesCard({
  cloud,
}: {
  cloud: Pick<
    CloudReminders,
    | "configured"
    | "loading"
    | "busy"
    | "membershipRole"
    | "listMembers"
    | "removeMember"
  >;
}) {
  const { locale, t } = useI18n();
  const [members, setMembers] = useState<MemberDevice[] | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [messageIsError, setMessageIsError] = useState(false);

  if (!cloud.configured || cloud.loading || cloud.membershipRole !== "owner") {
    return null;
  }

  const busy = working || cloud.busy;

  async function run(operation: () => Promise<string>) {
    setWorking(true);
    setMessage("");
    setMessageIsError(false);
    try {
      setMessage(await operation());
    } catch (error) {
      setMessage(getErrorMessage(error, t("cloud.operationFailed")));
      setMessageIsError(true);
    } finally {
      setConfirmingId(null);
      setWorking(false);
    }
  }

  const load = () =>
    run(async () => {
      setMembers(await cloud.listMembers());
      return "";
    });

  const remove = (id: string) =>
    run(async () => {
      await cloud.removeMember(id);
      setMembers((current) =>
        current?.filter((member) => member.id !== id) ?? null,
      );
      return t("devices.removed");
    });

  return (
    <section
      className="settings-card member-devices-card"
      aria-labelledby="member-devices-title"
    >
      <div className="settings-heading">
        <span className="settings-icon" aria-hidden="true">
          <InviteDeviceIcon />
        </span>
        <div>
          <h2 id="member-devices-title">{t("devices.title")}</h2>
          <p>{t("devices.subtitle")}</p>
        </div>
      </div>

      {members ? (
        <ul className="member-device-list">
          {members.map((member) => {
            const isOwner = member.role === "owner";
            const name = isOwner
              ? t("devices.thisDevice")
              : deviceName(member.pushHost) ?? t("devices.unknown");
            return (
              <li key={member.id}>
                <div>
                  <strong>{name}</strong>
                  <p>
                    {t("devices.joined", {
                      time: new Date(member.joinedAt).toLocaleString(locale, {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }),
                    })}
                    {" · "}
                    {t(
                      member.remindersEnabled && member.pushHost
                        ? "devices.remindersOn"
                        : "devices.remindersOff",
                    )}
                  </p>
                </div>
                {isOwner ? null : confirmingId === member.id ? (
                  <div className="member-device-confirm">
                    <p>{t("devices.confirm")}</p>
                    <div className="dialog-actions">
                      <button
                        className="secondary-button"
                        disabled={busy}
                        type="button"
                        onClick={() => setConfirmingId(null)}
                      >
                        {t("common.cancel")}
                      </button>
                      <button
                        className="danger-button"
                        disabled={busy}
                        type="button"
                        onClick={() => void remove(member.id)}
                      >
                        {t("devices.confirmRemove")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    aria-label={t("devices.removeAria", { name })}
                    className="danger-button"
                    disabled={busy}
                    type="button"
                    onClick={() => {
                      setMessage("");
                      setConfirmingId(member.id);
                    }}
                  >
                    {t("devices.remove")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      <button
        className="secondary-button full-width-button"
        disabled={busy}
        type="button"
        onClick={() => void load()}
      >
        {working
          ? t("reminder.processing")
          : t(members ? "devices.refresh" : "devices.show")}
      </button>

      {message ? (
        <p
          className={messageIsError ? "form-error" : "success-message"}
          role={messageIsError ? "alert" : "status"}
        >
          {message}
        </p>
      ) : null}
    </section>
  );
}
