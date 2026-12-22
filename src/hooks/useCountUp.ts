import { useEffect, useRef, useState } from "react";

function shouldSkipAnimation(): boolean {
  if (typeof window === "undefined") return true;
  if (typeof requestAnimationFrame === "undefined") return true;
  if (import.meta.env.MODE === "test") return true;
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

/**
 * 平滑插值數字變化（cubic ease-out）；在測試或減少動態偏好下立即回傳目標值。
 */
export function useCountUp(target: number, durationMs = 380): number {
  const skip = shouldSkipAnimation();
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (skip) {
      currentRef.current = target;
      setDisplay(target);
      return;
    }

    const from = currentRef.current;
    if (from === target) return;

    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      // The first frame can carry a timestamp from before startTime.
      const progress = Math.max(0, Math.min(elapsed / durationMs, 1));
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextValue = Math.round(from + (target - from) * eased);
      currentRef.current = nextValue;
      setDisplay(nextValue);

      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target, durationMs, skip]);

  return skip ? target : display;
}
