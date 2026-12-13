// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { installZoomPrevention } from "../src/preventZoom";

function createTouchMoveEvent(touchCount: number): TouchEvent {
  const event = new Event("touchmove", { cancelable: true }) as TouchEvent;
  const touches = Array.from({ length: touchCount }, (_, index) => ({
    identifier: index,
  })) as unknown as TouchList;
  Object.defineProperty(event, "touches", { value: touches });
  return event;
}

describe("installZoomPrevention", () => {
  it("以 passive: false 註冊並攔截 gesturestart、gesturechange 與 gestureend", () => {
    const addSpy = vi.spyOn(document, "addEventListener");
    const cleanup = installZoomPrevention(document);

    try {
      for (const type of ["gesturestart", "gesturechange", "gestureend"] as const) {
        expect(addSpy).toHaveBeenCalledWith(
          type,
          expect.any(Function),
          { passive: false },
        );
        const event = new Event(type, { cancelable: true });
        document.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true);
      }
    } finally {
      cleanup();
      addSpy.mockRestore();
    }
  });

  it("僅在多指觸控移動（touches.length > 1）時攔截 touchmove", () => {
    const addSpy = vi.spyOn(document, "addEventListener");
    const cleanup = installZoomPrevention(document);

    try {
      expect(addSpy).toHaveBeenCalledWith(
        "touchmove",
        expect.any(Function),
        { passive: false },
      );

      const singleTouch = createTouchMoveEvent(1);
      document.dispatchEvent(singleTouch);
      expect(singleTouch.defaultPrevented).toBe(false);

      const multiTouch = createTouchMoveEvent(2);
      document.dispatchEvent(multiTouch);
      expect(multiTouch.defaultPrevented).toBe(true);
    } finally {
      cleanup();
      addSpy.mockRestore();
    }
  });

  it("呼叫 cleanup 後會移除所有縮放攔截監聽器", () => {
    const cleanup = installZoomPrevention(document);
    cleanup();

    for (const type of ["gesturestart", "gesturechange", "gestureend"] as const) {
      const event = new Event(type, { cancelable: true });
      document.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }

    const multiTouch = createTouchMoveEvent(2);
    document.dispatchEvent(multiTouch);
    expect(multiTouch.defaultPrevented).toBe(false);
  });
});
