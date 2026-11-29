import { Wifi, WifiOff } from "lucide-react";

interface ConnectionPillProps {
  /** Board hub connected. */
  board: boolean;
  /** Audio room connected. */
  audio: boolean;
  className?: string;
}

/**
 * One connection indicator for the live-class top bars (replaces the separate
 * Board/Audio pills, which ate a lot of room on phones). All good → a quiet
 * green dot ("Live"); anything down → an amber pill that names what's
 * reconnecting, so the problem is still obvious at a glance.
 */
export default function ConnectionPill({ board, audio, className }: ConnectionPillProps) {
  const ok = board && audio;
  const down = [!board && "Board", !audio && "Audio"].filter(Boolean).join(" & ");
  const title = ok ? "Board and audio connected" : `${down} reconnecting…`;

  return (
    <span
      title={title}
      aria-label={title}
      role="status"
      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold ${
        ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-amber-200 bg-amber-50 text-amber-700"
      } ${className ?? ""}`}
    >
      {ok ? (
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
        </span>
      ) : (
        <WifiOff className="size-3.5" />
      )}
      <span className={ok ? "hidden sm:inline" : "max-sm:sr-only"}>{ok ? "Live" : `${down} offline`}</span>
      {ok && <Wifi className="hidden size-3.5 lg:inline" />}
    </span>
  );
}
