import { useState } from "react";
import { RotateCw, X } from "lucide-react";

const DISMISS_KEY = "rotateHintDismissed";

/**
 * Small note shown over a wide board on a portrait screen (recorded board and
 * replay only): turning the device sideways makes the board much bigger.
 * Dismissal lasts for the browser tab's session.
 */
export function RotateHint({ show, placement = "top" }: { show: boolean; placement?: "top" | "bottom" }) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (!show || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* not persisted; hidden for this render tree anyway */
    }
  };

  return (
    <div
      role="status"
      className={`pointer-events-auto absolute ${placement === "top" ? "top-3" : "bottom-20"} left-1/2 z-30 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 rounded-full border border-gray-200 bg-white/95 py-1.5 pr-1.5 pl-3 text-xs font-medium text-gray-700 shadow-md`}
    >
      <RotateCw className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden />
      <span>Turn your phone sideways for a bigger board</span>
      <button
        type="button"
        onClick={dismiss}
        className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
        aria-label="Dismiss"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export default RotateHint;
