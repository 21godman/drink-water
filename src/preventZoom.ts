/**
 * 攔截 iOS WebKit 的雙指手勢與多指觸控縮放事件，避免 PWA / Safari 頁面被意外縮放。
 */
export function installZoomPrevention(target: Document = document): () => void {
  const preventGestureZoom = (event: Event): void => {
    event.preventDefault();
  };

  const preventMultiTouchMove = (event: TouchEvent): void => {
    if (event.touches.length > 1) {
      event.preventDefault();
    }
  };

  const options: AddEventListenerOptions = { passive: false };

  target.addEventListener("gesturestart", preventGestureZoom, options);
  target.addEventListener("gesturechange", preventGestureZoom, options);
  target.addEventListener("gestureend", preventGestureZoom, options);
  target.addEventListener("touchmove", preventMultiTouchMove, options);

  return () => {
    target.removeEventListener("gesturestart", preventGestureZoom, options);
    target.removeEventListener("gesturechange", preventGestureZoom, options);
    target.removeEventListener("gestureend", preventGestureZoom, options);
    target.removeEventListener("touchmove", preventMultiTouchMove, options);
  };
}
