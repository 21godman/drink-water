import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import BottomSheet from "../src/components/BottomSheet";

function dispatchPointer(
  target: Element,
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel",
  { clientY, pointerId = 1, pointerType = "touch" }: {
    clientY: number;
    pointerId?: number;
    pointerType?: string;
  },
) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, {
    clientY: { value: clientY },
    pointerId: { value: pointerId },
    pointerType: { value: pointerType },
    button: { value: 0 },
  });
  act(() => {
    target.dispatchEvent(event);
  });
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("BottomSheet", () => {
  it("往下滑動超過門檻會收合並呼叫 onClose", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <BottomSheet
        labelledBy="sheet-title"
        onClose={onClose}
        header={<h2 id="sheet-title">新增容器</h2>}
      >
        <p>內容</p>
      </BottomSheet>,
    );

    const dragZone = document.querySelector(".sheet-drag-zone")!;
    const dialog = screen.getByRole("dialog");

    dispatchPointer(dragZone, "pointerdown", { clientY: 100 });
    dispatchPointer(dragZone, "pointermove", { clientY: 240 });
    expect(dialog.getAttribute("style")).toContain("translateY(140px)");

    dispatchPointer(dragZone, "pointerup", { clientY: 240 });
    expect(dialog.className).toContain("is-closing");
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(220);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("往下滑動距離不夠且速度慢時會彈回不關閉", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <BottomSheet
        labelledBy="sheet-title"
        onClose={onClose}
        header={<h2 id="sheet-title">新增容器</h2>}
      >
        <p>內容</p>
      </BottomSheet>,
    );

    const dragZone = document.querySelector(".sheet-drag-zone")!;
    const dialog = screen.getByRole("dialog");

    dispatchPointer(dragZone, "pointerdown", { clientY: 100 });
    dispatchPointer(dragZone, "pointermove", { clientY: 130 });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    dispatchPointer(dragZone, "pointerup", { clientY: 130 });

    expect(dialog.className).not.toContain("is-closing");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("往上滑動不會把半窗拉離底部", () => {
    const onClose = vi.fn();
    render(
      <BottomSheet
        labelledBy="sheet-title"
        onClose={onClose}
        header={<h2 id="sheet-title">新增容器</h2>}
      >
        <p>內容</p>
      </BottomSheet>,
    );

    const dragZone = document.querySelector(".sheet-drag-zone")!;
    const dialog = screen.getByRole("dialog");

    dispatchPointer(dragZone, "pointerdown", { clientY: 200 });
    dispatchPointer(dragZone, "pointermove", { clientY: 120 });
    expect(dialog.getAttribute("style")).toBeNull();

    dispatchPointer(dragZone, "pointerup", { clientY: 120 });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("在標題列的關閉按鈕上滑動不會啟動拖曳", () => {
    const onClose = vi.fn();
    render(
      <BottomSheet
        labelledBy="sheet-title"
        onClose={onClose}
        header={
          <div>
            <h2 id="sheet-title">新增容器</h2>
            <button type="button" onClick={onClose}>
              ×
            </button>
          </div>
        }
      >
        <p>內容</p>
      </BottomSheet>,
    );

    const closeButton = screen.getByRole("button", { name: "×" });
    const dialog = screen.getByRole("dialog");

    dispatchPointer(closeButton, "pointerdown", { clientY: 100 });
    dispatchPointer(closeButton, "pointermove", { clientY: 250 });
    expect(dialog.className).not.toContain("is-dragging");

    fireEvent.click(closeButton);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("dismissible 為 false 時無法滑動、點背景或按 Escape 關閉", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <BottomSheet
        dismissible={false}
        labelledBy="sheet-title"
        onClose={onClose}
        header={<h2 id="sheet-title">確認清除</h2>}
      >
        <p>內容</p>
      </BottomSheet>,
    );

    const backdrop = document.querySelector(".dialog-backdrop")!;
    const dragZone = document.querySelector(".sheet-drag-zone")!;

    dispatchPointer(dragZone, "pointerdown", { clientY: 100 });
    dispatchPointer(dragZone, "pointermove", { clientY: 260 });
    dispatchPointer(dragZone, "pointerup", { clientY: 260 });
    fireEvent.mouseDown(backdrop);
    fireEvent.keyDown(window, { key: "Escape" });

    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("按下 Escape 鍵可關閉半窗", () => {
    const onClose = vi.fn();
    render(
      <BottomSheet
        labelledBy="sheet-title"
        onClose={onClose}
        header={<h2 id="sheet-title">新增容器</h2>}
      >
        <p>內容</p>
      </BottomSheet>,
    );

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
