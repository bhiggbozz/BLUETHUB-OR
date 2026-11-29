import toast from "react-hot-toast";
import { Button } from "@bluethub/ui-kit";
import { Loader2, Lock } from "lucide-react";

interface ClassEndedOverlayProps {
  /** Body line under the title. */
  message: string;
  /** Shown with a spinner while the teacher's recording is being saved. */
  saving?: boolean;
  /** Escape hatch if the server's ClassEnded never arrives (e.g. offline). */
  actionLabel?: string;
  onAction?: () => void;
}

const LOCKED_TOAST = "The class has ended — anything drawn now won't be saved.";

/**
 * Covers the board area once a class is over (time ran out or the class was
 * ended). The boards underneath are already locked; this makes that obvious
 * and turns any attempt to keep drawing into a clear "won't be saved" notice
 * instead of strokes silently going nowhere.
 */
export default function ClassEndedOverlay({ message, saving, actionLabel, onAction }: ClassEndedOverlayProps) {
  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-slate-900/10 p-3 backdrop-blur-[1px]"
      onPointerDown={() => toast(LOCKED_TOAST, { id: "class-ended-locked", icon: "🔒" })}
    >
      <div
        role="alert"
        onPointerDown={(e) => e.stopPropagation()}
        className="flex w-full max-w-md items-start gap-3 rounded-2xl border border-red-200 bg-white p-4 shadow-xl"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
          <Lock className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-800">This class has ended</p>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{message}</p>
          {saving && (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-chestnut">
              <Loader2 className="size-3.5 animate-spin" /> Saving the class recording…
            </p>
          )}
          {!saving && actionLabel && onAction && (
            <Button size="sm" className="mt-3" onClick={onAction}>
              {actionLabel}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
