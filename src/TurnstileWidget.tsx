import { useEffect, useRef } from "react";
import { useI18n } from "./i18n";

const TURNSTILE_SCRIPT_ID = "cloudflare-turnstile-script";
const TURNSTILE_SCRIPT_URL =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type TurnstileApi = {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => void;
      theme: "light";
      language: string;
    },
  ) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);

  return new Promise((resolve, reject) => {
    const existing = document.getElementById(
      TURNSTILE_SCRIPT_ID,
    ) as HTMLScriptElement | null;
    const script = existing ?? document.createElement("script");

    const handleLoad = () => {
      if (window.turnstile) {
        resolve(window.turnstile);
      } else {
        script.remove();
        reject(new Error("turnstile_load_failed"));
      }
    };
    const handleError = () => {
      script.remove();
      reject(new Error("turnstile_load_failed"));
    };

    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
    if (!existing) {
      script.id = TURNSTILE_SCRIPT_ID;
      script.src = TURNSTILE_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      document.head.append(script);
    }
  });
}

export default function TurnstileWidget({
  siteKey,
  onToken,
  onError,
}: {
  siteKey: string;
  onToken: (token: string) => void;
  onError: (message: string) => void;
}) {
  const { language, t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const renderedConfigRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let api: TurnstileApi | null = null;
    let widgetId: string | null = null;
    const configKey = `${siteKey}:${language}`;

    if (
      renderedConfigRef.current !== null &&
      renderedConfigRef.current !== configKey
    ) {
      onToken("");
    }
    renderedConfigRef.current = configKey;

    loadTurnstile()
      .then((loadedApi) => {
        if (!active || !containerRef.current) return;
        api = loadedApi;
        widgetId = loadedApi.render(containerRef.current, {
          sitekey: siteKey,
          callback: onToken,
          "expired-callback": () => onToken(""),
          "error-callback": () => onError(t("turnstile.failed")),
          theme: "light",
          language: language === "zh-TW" ? "zh-tw" : language,
        });
      })
      .catch((error: unknown) => {
        if (active) {
          onError(
            error instanceof Error && error.message !== "turnstile_load_failed"
              ? error.message
              : t("turnstile.loadFailed"),
          );
        }
      });

    return () => {
      active = false;
      if (api && widgetId) api.remove(widgetId);
    };
  }, [language, onError, onToken, siteKey, t]);

  return <div className="turnstile-widget" ref={containerRef} />;
}
