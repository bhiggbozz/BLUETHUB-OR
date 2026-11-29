import { useEffect } from "react";

/** Platform-appropriate label for the palette shortcut. */
export const PALETTE_SHORTCUT =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";

/**
 * Global ⌘K / Ctrl+K toggle. Skipped inside rich-text editors (contenteditable),
 * where Ctrl+K usually means "insert link" — e.g. the assessment answer editor.
 */
export function useCommandPaletteHotkey(toggle: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.isContentEditable) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);
}
