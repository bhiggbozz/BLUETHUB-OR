import { useEffect } from "react";

/**
 * Keeps the device screen on while `active` is true — a live class must never
 * dim/lock mid-lesson (a sleeping phone drops the hub + audio connections and
 * the student silently misses the board).
 *
 * Uses the Screen Wake Lock API (Chrome/Edge/Android 84+, Safari 16.4+,
 * Firefox 126+). The browser releases the lock whenever the tab is hidden, so
 * it's re-requested every time the page becomes visible again. Some browsers
 * reject a request made without a recent user gesture — in that case the next
 * tap/click/keypress retries it.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let disposed = false;
    let requesting = false;

    const acquire = async () => {
      if (disposed || requesting || document.visibilityState !== "visible") return;
      if (sentinel && !sentinel.released) return;
      requesting = true;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (disposed) {
          void lock.release();
          return;
        }
        sentinel = lock;
      } catch {
        // Not allowed right now (no user gesture yet, battery saver, policy) —
        // the gesture/visibility listeners below retry.
      } finally {
        requesting = false;
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    const onGesture = () => void acquire();

    void acquire();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pointerdown", onGesture, { passive: true });
    window.addEventListener("keydown", onGesture);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
      if (sentinel && !sentinel.released) void sentinel.release();
      sentinel = null;
    };
  }, [active]);
}
