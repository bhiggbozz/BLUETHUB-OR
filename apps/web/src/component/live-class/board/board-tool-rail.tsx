import { Pencil, Eraser, Undo2 } from "lucide-react";

interface BoardToolRailProps {
  tool: "pen" | "eraser";
  onToolChange: (tool: "pen" | "eraser") => void;
  onUndo: () => void;
  className?: string;
}

/** The board's tool rail — Undo / Pen / Eraser as a compact vertical pill of
 * icon buttons that floats at the board's left edge (see `BoardStage`), so it
 * takes no fixed layout space away from the board. */
export default function BoardToolRail({ tool, onToolChange, onUndo, className }: BoardToolRailProps) {
  const toolButton = (value: "pen" | "eraser", label: string, Icon: typeof Pencil) => (
    <button
      type="button"
      onClick={() => onToolChange(value)}
      title={label}
      aria-label={label}
      aria-pressed={tool === value}
      className={`flex size-10 shrink-0 items-center justify-center rounded-xl transition-all short:size-9 ${
        tool === value
          ? "bg-chestnut text-white shadow-[0_2px_8px_-2px_rgba(41,35,130,0.5)]"
          : "text-slate-600 hover:bg-slate-100 active:scale-95"
      }`}
    >
      <Icon className="size-[18px]" />
    </button>
  );

  return (
    <div
      className={`flex flex-col items-center gap-1 rounded-2xl border border-slate-200/80 bg-white/95 p-1.5 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.25)] backdrop-blur short:p-1 ${className ?? ""}`}
    >
      <button
        type="button"
        onClick={onUndo}
        title="Undo your last stroke"
        aria-label="Undo your last stroke"
        className="flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition-all hover:bg-slate-100 active:scale-95 short:size-9"
      >
        <Undo2 className="size-[18px]" />
      </button>
      <div className="h-px w-6 shrink-0 bg-slate-200" />
      {toolButton("pen", "Pen", Pencil)}
      {toolButton("eraser", "Eraser", Eraser)}
    </div>
  );
}
