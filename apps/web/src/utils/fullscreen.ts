/**
 * Browser full-screen helpers for the live classroom. Full screen is the only
 * way a web page can hide the browser's own address bar, tab strip and the
 * phone's status/navigation bars, so the board gets the whole display.
 *
 * Browsers only allow entering full screen from inside a user gesture (a tap
 * or click handler, before any `await`). Every helper is a silent no-op where
 * the API is missing (e.g. iPhone Safari) or refuses.
 */

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

export function isFullscreenSupported(): boolean {
  const el = document.documentElement as FullscreenElement;
  return typeof el.requestFullscreen === "function" || typeof el.webkitRequestFullscreen === "function";
}

export function isFullscreen(): boolean {
  const doc = document as FullscreenDocument;
  return !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

/** Phones and tablets — where the browser chrome eats the most board space. */
export function isTouchDevice(): boolean {
  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

/** Must be called synchronously from a tap/click handler. */
export function enterFullscreen(): void {
  if (isFullscreen()) return;
  const el = document.documentElement as FullscreenElement;
  try {
    const result = el.requestFullscreen
      ? el.requestFullscreen({ navigationUI: "hide" })
      : el.webkitRequestFullscreen?.();
    if (result && typeof (result as Promise<void>).catch === "function") {
      (result as Promise<void>).catch(() => {});
    }
  } catch {
    /* refused — the room still works, just with the browser bars showing */
  }
}

export function exitFullscreen(): void {
  if (!isFullscreen()) return;
  const doc = document as FullscreenDocument;
  try {
    const result = doc.exitFullscreen ? doc.exitFullscreen() : doc.webkitExitFullscreen?.();
    if (result && typeof (result as Promise<void>).catch === "function") {
      (result as Promise<void>).catch(() => {});
    }
  } catch {
    /* already out */
  }
}

/** Called from the tap that opens a class: phones/tablets go straight to a
 * full-screen board; desktops keep their window and get the toggle instead. */
export function enterFullscreenOnTouch(): void {
  if (isTouchDevice()) enterFullscreen();
}
