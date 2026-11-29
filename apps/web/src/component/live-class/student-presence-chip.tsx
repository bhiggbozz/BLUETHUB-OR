import type { PresenceEntry } from "@/hooks/useClassPresence";
import SpeakToggle from "./speak-toggle";
import { HandOrderBadge } from "./raised-hands";

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

const presenceText = (entry: PresenceEntry | undefined): string => {
  switch (entry?.state) {
    case "in":
      return entry.at ? `In class · joined ${timeFmt.format(entry.at)}` : "In class";
    case "left":
      return entry.at ? `Left the class at ${timeFmt.format(entry.at)}` : "Left the class";
    default:
      return "Hasn't joined yet";
  }
};

/** Green = in the room, red = left, grey = not joined yet. Pulses while the
 * student is talking. */
export function PresenceDot({ entry, speaking }: { entry?: PresenceEntry; speaking?: boolean }) {
  const state = entry?.state ?? "notJoined";
  const color = state === "in" ? "bg-emerald-500" : state === "left" ? "bg-red-500" : "bg-slate-300";
  return (
    <span className="relative flex size-2.5 shrink-0" aria-hidden>
      {speaking && state === "in" && (
        <span className="absolute inset-0 -m-0.5 animate-ping rounded-full bg-emerald-400/70" />
      )}
      <span className={`relative size-2.5 rounded-full ring-2 ring-white ${color}`} />
    </span>
  );
}

interface StudentPresenceChipProps {
  name: string;
  presence?: PresenceEntry;
  boardNumber: number;
  handOrder: number | null;
  canSpeak: boolean;
  isSpeaking: boolean;
  focused: boolean;
  onFocus: () => void;
  onToggleSpeak: (allow: boolean) => void | Promise<void>;
  className?: string;
}

/**
 * One student in the teacher's strip: presence dot, name, the board they're
 * on, their raised-hand position, and the mic permission toggle — all in a
 * single pill (previously the name appeared twice, once on the focus button
 * and again on the mic toggle).
 */
export default function StudentPresenceChip({
  name,
  presence,
  boardNumber,
  handOrder,
  canSpeak,
  isSpeaking,
  focused,
  onFocus,
  onToggleSpeak,
  className,
}: StudentPresenceChipProps) {
  const state = presence?.state ?? "notJoined";
  const status = presenceText(presence);

  return (
    <div
      className={`flex shrink-0 items-center gap-1 rounded-full border py-0.5 pl-1 pr-0.5 transition-colors ${
        focused
          ? "border-chestnut bg-chestnut text-white shadow-[0_2px_8px_-2px_rgba(41,35,130,0.5)]"
          : state === "left"
            ? "border-red-200 bg-red-50/60"
            : "border-slate-200 bg-white"
      } ${className ?? ""}`}
    >
      <button
        type="button"
        onClick={onFocus}
        title={`${name} — ${status}. Open their board.`}
        aria-label={`${name}, ${status}. Open their board (currently on board ${boardNumber}).`}
        aria-pressed={focused}
        className={`flex min-w-0 flex-1 items-center gap-1.5 rounded-full py-1 pl-1.5 pr-1 text-left text-xs font-semibold ${
          focused ? "" : state === "notJoined" ? "text-slate-400" : "text-slate-700"
        }`}
      >
        {handOrder !== null && <HandOrderBadge order={handOrder} />}
        <PresenceDot entry={presence} speaking={isSpeaking} />
        <span className="min-w-0 max-w-[8.5rem] flex-1 truncate">{name}</span>
        <span
          className={`rounded-full px-1.5 py-px text-[10px] font-bold ${
            focused ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500"
          }`}
        >
          B{boardNumber}
        </span>
      </button>
      <SpeakToggle name={name} canSpeak={canSpeak} onToggle={onToggleSpeak} />
    </div>
  );
}
