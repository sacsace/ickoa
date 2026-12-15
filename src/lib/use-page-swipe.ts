"use client";

import { useRef, type TouchEvent } from "react";

type Step = -1 | 1;

export function swipeStep(dx: number, dy: number): Step | 0 {
  if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}

function isZoomed() {
  return (window.visualViewport?.scale ?? 1) > 1.01;
}

/** Leave scrolling, pinch zoom and media controls to the browser. */
export function usePageSwipe(onStep?: (step: Step) => void) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);

  function cancel() {
    start.current = null;
  }

  function onTouchStart(event: TouchEvent) {
    cancel();
    if (!onStep || event.touches.length !== 1 || isZoomed()) return;
    if (event.target instanceof Element && event.target.closest("button, a, video, input, select, textarea")) return;
    const touch = event.touches[0];
    start.current = { id: touch.identifier, x: touch.clientX, y: touch.clientY };
  }

  function onTouchMove(event: TouchEvent) {
    const origin = start.current;
    if (!origin) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== origin.id) return cancel();
    const dy = Math.abs(touch.clientY - origin.y);
    if (dy > 12 && dy > Math.abs(touch.clientX - origin.x)) cancel();
  }

  function onTouchEnd(event: TouchEvent) {
    const origin = start.current;
    cancel();
    if (!onStep || !origin || event.touches.length || isZoomed()) return;
    const touch = event.changedTouches[0];
    if (touch?.identifier !== origin.id || window.getSelection()?.isCollapsed === false) return;
    const step = swipeStep(touch.clientX - origin.x, touch.clientY - origin.y);
    if (!step) return;
    // A swipe on the lightbox backdrop must not also produce a click to close it.
    if (event.cancelable) event.preventDefault();
    onStep(step);
  }

  return { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: cancel };
}
