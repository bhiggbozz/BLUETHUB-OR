import { useState, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";

interface BoardStageProps {
  /** The board itself — fills the whole stage. */
  canvas: ReactNode;
  /** Pen / eraser / undo — floats at the left edge, vertically centred. */
  toolRail?: ReactNode;
  /** Boards, colours, width, clear — a drawer that slides in from the right. */
  panel?: ReactNode;
  /** Anything else floating over the board (status chips…). */
  overlay?: ReactNode;
  className?: string;
}

/**
 * Full-bleed board layout for the live classroom: the canvas takes all of the
 * space and the drawing tools float over it, so nothing permanently eats board
 * room. The properties drawer is closed by default; its arrow tab is always
 * visible at the right edge and slides the drawer in and out.
 */
export default function BoardStage({ canvas, toolRail, panel, overlay, className }: BoardStageProps) {
  const [panelOpen, setPanelOpen] = useState(false);

  return (
    <div className={`relative h-full w-full overflow-hidden ${className ?? ""}`}>
      <div className="absolute inset-0">{canvas}</div>

      {overlay}

      {toolRail && (
        <div className="pointer-events-none absolute inset-y-0 left-2 z-20 flex items-center short:left-1.5">
          <div className="pointer-events-auto">{toolRail}</div>
        </div>
      )}

      {panel && (
        <div
          className="pointer-events-none absolute right-0 top-1/2 z-30 flex items-center transition-transform duration-300 ease-out motion-reduce:transition-none"
          // Closed: slid right by its own width minus the arrow tab, so only
          // the tab stays on screen.
          style={{ transform: `translate(${panelOpen ? "0px" : "calc(100% - 2.25rem)"}, -50%)` }}
        >
          <button
            type="button"
            onClick={() => setPanelOpen((open) => !open)}
            aria-expanded={panelOpen}
            aria-label={panelOpen ? "Hide board tools" : "Show board tools"}
            title={panelOpen ? "Hide board tools" : "Show board tools"}
            className="pointer-events-auto flex h-14 w-9 shrink-0 items-center justify-center rounded-l-2xl border border-r-0 border-slate-200/80 bg-white/95 text-slate-600 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.3)] backdrop-blur transition-colors hover:text-chestnut"
          >
            <ChevronLeft
              className={`size-5 transition-transform duration-300 ${panelOpen ? "rotate-180" : ""}`}
            />
          </button>
          <div
            className="pointer-events-auto mr-2 max-h-[calc(100dvh-8rem)] overflow-y-auto short:max-h-[calc(100dvh-6.5rem)]"
            aria-hidden={!panelOpen}
            inert={!panelOpen}
          >
            {panel}
          </div>
        </div>
      )}
    </div>
  );
}
