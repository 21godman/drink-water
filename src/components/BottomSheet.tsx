import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

type BottomSheetProps = {
  onClose: () => void;
  dismissible?: boolean;
  role?: "dialog" | "alertdialog";
  labelledBy: string;
  describedBy?: string;
  className?: string;
  header: ReactNode;
  children: ReactNode;
};

type DragState = {
  pointerId: number;
  startY: number;
  startTime: number;
  lastY: number;
  lastTime: number;
  deltaY: number;
};

const CLOSE_ANIMATION_MS = 200;
const FLICK_MIN_DISTANCE_PX = 24;
const FLICK_VELOCITY_THRESHOLD = 0.55;
const MIN_DISMISS_DISTANCE_PX = 64;
const MAX_DISMISS_DISTANCE_PX = 100;

export default function BottomSheet({
  onClose,
  dismissible = true,
  role = "dialog",
  labelledBy,
  describedBy,
  className,
  header,
  children,
}: BottomSheetProps) {
  const sheetRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const onCloseRef = useRef(onClose);

  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!dismissible || isClosing) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseRef.current();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [dismissible, isClosing]);

  function startAnimatedClose() {
    if (isClosing) return;
    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      onCloseRef.current();
      return;
    }
    setIsDragging(false);
    setIsClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, CLOSE_ANIMATION_MS);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dismissible || isClosing) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;

    const target = event.target as Element | null;
    if (target?.closest?.("button, a, input, select, textarea, label")) {
      return;
    }

    const now = performance.now();
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startTime: now,
      lastY: event.clientY,
      lastTime: now,
      deltaY: 0,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setIsDragging(true);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const now = performance.now();
    const clampedDelta = Math.max(0, event.clientY - drag.startY);
    drag.deltaY = clampedDelta;
    if (now > drag.lastTime) {
      drag.lastY = event.clientY;
      drag.lastTime = now;
    }
    setDragOffset(clampedDelta);
  }

  function finishDrag(
    event: ReactPointerEvent<HTMLDivElement>,
    cancelled: boolean,
  ) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }

    if (cancelled) {
      setIsDragging(false);
      setDragOffset(0);
      return;
    }

    const now = performance.now();
    const sheetHeight = sheetRef.current?.getBoundingClientRect().height || 360;
    const distanceThreshold = Math.min(
      MAX_DISMISS_DISTANCE_PX,
      Math.max(MIN_DISMISS_DISTANCE_PX, sheetHeight * 0.25),
    );
    const totalElapsed = Math.max(1, now - drag.startTime);
    const avgVelocity = drag.deltaY / totalElapsed;
    const shouldDismiss =
      drag.deltaY >= distanceThreshold ||
      (drag.deltaY >= FLICK_MIN_DISTANCE_PX &&
        avgVelocity >= FLICK_VELOCITY_THRESHOLD);

    if (shouldDismiss) {
      startAnimatedClose();
    } else {
      setIsDragging(false);
      setDragOffset(0);
    }
  }

  const backdropAlpha = isClosing
    ? 0
    : isDragging
      ? Math.max(0.08, 0.36 * (1 - Math.min(1, dragOffset / 320)))
      : undefined;

  return (
    <div
      className={`dialog-backdrop${isDragging ? " is-dragging" : ""}${isClosing ? " is-closing" : ""}`}
      role="presentation"
      style={
        backdropAlpha !== undefined
          ? { backgroundColor: `rgba(58, 48, 42, ${backdropAlpha.toFixed(3)})` }
          : undefined
      }
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && dismissible && !isClosing) {
          onClose();
        }
      }}
    >
      <section
        ref={sheetRef}
        className={`bottom-sheet${className ? ` ${className}` : ""}${isDragging ? " is-dragging" : ""}${isClosing ? " is-closing" : ""}`}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        style={
          !isClosing && dragOffset > 0
            ? { transform: `translateY(${dragOffset}px)` }
            : undefined
        }
      >
        <div
          className={`sheet-drag-zone${dismissible ? "" : " is-disabled"}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => finishDrag(event, false)}
          onPointerCancel={(event) => finishDrag(event, true)}
        >
          <div className="sheet-handle" aria-hidden="true" />
          {header}
        </div>
        {children}
      </section>
    </div>
  );
}
