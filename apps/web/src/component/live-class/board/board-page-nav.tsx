import { Button } from "@bluethub/ui-kit";
import { Plus } from "lucide-react";
import { MAX_BOARDS } from "@/hooks/useLiveBoardStrokes";

interface BoardPageNavProps {
  currentBoard: number;
  availableBoards: number[];
  onSwitch: (boardIndex: number) => void;
  onAdd: () => void;
  /** "row" scrolls sideways; "grid" wraps into rows of four (side panel). */
  layout?: "row" | "grid";
  className?: string;
}

/** The board/page navigator — board chips (`B1 … B15`) plus an "add board"
 * action. Jumps straight to any board, not just the next/previous one. Once
 * MAX_BOARDS exist the add button is hidden. */
export default function BoardPageNav({
  currentBoard,
  availableBoards,
  onSwitch,
  onAdd,
  layout = "row",
  className,
}: BoardPageNavProps) {
  const atLimit = availableBoards.length >= MAX_BOARDS;

  return (
    <div
      className={`${layout === "grid" ? "grid grid-cols-4 gap-2" : "flex items-center gap-2 overflow-x-auto"} ${
        className ?? ""
      }`}
    >
      {availableBoards.map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onSwitch(n)}
          title={`Switch to board B${n}`}
          aria-label={`Switch to board B${n}`}
          aria-pressed={currentBoard === n}
          className={`flex size-9 shrink-0 items-center justify-center rounded-full font-bold leading-none tracking-tight transition-all short:size-8 ${
            n >= 10 ? "text-[11px]" : "text-xs"
          } ${
            currentBoard === n
              ? "bg-chestnut text-white shadow-[0_2px_8px_-2px_rgba(41,35,130,0.5)]"
              : "border border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50"
          }`}
        >
          B{n}
        </button>
      ))}
      {!atLimit && (
        <Button
          size="sm"
          variant="outline"
          onClick={onAdd}
          className="size-9 shrink-0 rounded-full border-dashed p-0 text-slate-500 hover:border-chestnut hover:text-chestnut short:size-8"
          title="Create new board"
          aria-label="Create new board"
        >
          <Plus className="size-4" />
        </Button>
      )}
    </div>
  );
}
