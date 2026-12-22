import { useEffect, useState } from "react";
import { localDateKey } from "../appState";

function msUntilNextHour(reference: Date): number {
  const next = new Date(reference);
  next.setHours(next.getHours() + 1, 0, 1, 0);
  return Math.max(next.getTime() - reference.getTime(), 1_000);
}

/**
 * 追蹤裝置本地日期與小時，跨小時、跨午夜或從背景切回前景時自動觸發重新計算。
 */
export function useDayRollover(): { now: Date; todayKey: string } {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const syncIfChanged = () => {
      const current = new Date();
      setNow((prev) =>
        localDateKey(prev) === localDateKey(current) &&
        prev.getHours() === current.getHours()
          ? prev
          : current,
      );
    };

    let timer = window.setTimeout(
      () => {
        setNow(new Date());
      },
      msUntilNextHour(now),
    );

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        syncIfChanged();
      }
    };

    window.addEventListener("focus", syncIfChanged);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", syncIfChanged);
      document.removeEventListener("visibilitychange", handleVisibility);
      timer = 0;
    };
  }, [now]);

  return { now, todayKey: localDateKey(now) };
}
