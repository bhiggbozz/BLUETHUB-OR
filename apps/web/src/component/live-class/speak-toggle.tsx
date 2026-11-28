import { useState } from "react";
import { Mic, MicOff, Loader2 } from "lucide-react";

interface SpeakToggleProps {
  name: string;
  canSpeak: boolean;
  onToggle: (allow: boolean) => void | Promise<void>;
  disabled?: boolean;
}

/** Teacher-only per-student mic allow/deny button (rendered inside the
 * student's chip, which already shows their name and speaking state). The
 * actual permission is enforced server-side (`appliedNow` on the response may
 * be `false` if the student isn't connected to audio yet — this just reflects
 * the server's last-known state, it doesn't guarantee an immediate effect). */
export default function SpeakToggle({ name, canSpeak, onToggle, disabled }: SpeakToggleProps) {
  const [pending, setPending] = useState(false);

  const handleClick = async () => {
    if (disabled || pending) return;
    setPending(true);
    try {
      await onToggle(!canSpeak);
    } finally {
      setPending(false);
    }
  };

  const label = canSpeak ? `Mute ${name}` : `Let ${name} speak`;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || pending}
      title={label}
      aria-label={label}
      aria-pressed={canSpeak}
      className={`flex size-7 shrink-0 items-center justify-center rounded-full transition-colors ${
        canSpeak ? "bg-green-100 text-green-700 hover:bg-green-200" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
      } disabled:opacity-50`}
    >
      {pending ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : canSpeak ? (
        <Mic className="size-3.5" />
      ) : (
        <MicOff className="size-3.5" />
      )}
    </button>
  );
}
