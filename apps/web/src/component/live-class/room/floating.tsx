import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Maximize, Minimize } from "lucide-react";
import { exitFullscreen, enterFullscreen, isFullscreen, isFullscreenSupported } from "@/utils/fullscreen";

/**
 * Building blocks for the full-screen live classroom: the board fills the
 * whole viewport and every control floats above it in small rounded
 * containers, instead of fixed header rows that eat board height.
 */

const SURFACE =
  "rounded-2xl border border-slate-200/80 bg-white/95 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.25)] backdrop-blur";

/** A compact floating container — a row of controls, or a title chip. */
export function FloatingBar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={`pointer-events-auto flex items-center gap-1.5 p-1 ${SURFACE} ${className ?? ""}`}>{children}</div>
  );
}

/** Round launcher, chat-widget style — sits in a bottom corner. */
export function FloatingLauncher({
  children,
  badge,
  active,
  className,
  ...buttonProps
}: {
  children: ReactNode;
  badge?: ReactNode;
  active?: boolean;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">) {
  return (
    <button
      type="button"
      {...buttonProps}
      className={`pointer-events-auto relative flex size-12 shrink-0 items-center justify-center rounded-full shadow-[0_8px_24px_-6px_rgba(41,35,130,0.55)] transition-transform hover:scale-105 active:scale-95 short:size-11 ${
        active ? "bg-amber-500 text-white" : "bg-chestnut text-white"
      } ${className ?? ""}`}
    >
      {children}
      {badge !== undefined && badge !== null && (
        <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[10px] font-bold text-chestnut shadow ring-1 ring-slate-200">
          {badge}
        </span>
      )}
    </button>
  );
}

/** Enter/leave browser full screen (hides the address bar and system bars). */
export function FullscreenButton({ className }: { className?: string }) {
  const [active, setActive] = useState(isFullscreen);

  useEffect(() => {
    const sync = () => setActive(isFullscreen());
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);

  if (!isFullscreenSupported()) return null;

  const label = active ? "Exit full screen" : "Full screen";
  return (
    <button
      type="button"
      onClick={() => (active ? exitFullscreen() : enterFullscreen())}
      title={label}
      aria-label={label}
      className={`pointer-events-auto flex size-10 shrink-0 items-center justify-center text-slate-600 transition-colors hover:text-chestnut short:size-9 ${SURFACE} ${className ?? ""}`}
    >
      {active ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
    </button>
  );
}

/** Yellow frame around a board that's being presented to the class. Sits
 * over the board (pointer-events-none) so drawing still works underneath. */
export function PresentingFrame() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-20 border-4 border-amber-400 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.6)] short:border-[3px]"
    />
  );
}

/** "Tobi is presenting" pill, under the top bar. */
export function PresentingBanner({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      role="status"
      className={`pointer-events-auto flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-full border border-amber-300 bg-amber-50/95 py-1 pl-3 pr-1 text-xs font-semibold text-amber-800 shadow-[0_6px_24px_-8px_rgba(15,23,42,0.25)] backdrop-blur ${className ?? ""}`}
    >
      <span className="relative flex size-2 shrink-0">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-75" />
        <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
      </span>
      {children}
    </div>
  );
}

let mountedRooms = 0;

/** Leave full screen when the classroom closes (end, leave, back). The exit
 * waits a tick so React StrictMode's dev-only unmount→remount doesn't kick the
 * room out of full screen the moment it opens. */
export function useExitFullscreenOnUnmount() {
  useEffect(() => {
    mountedRooms += 1;
    return () => {
      mountedRooms -= 1;
      setTimeout(() => {
        if (mountedRooms === 0) exitFullscreen();
      }, 0);
    };
  }, []);
}
