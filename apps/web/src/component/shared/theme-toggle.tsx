import { useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@bluethub/ui-kit";
import { useAppTheme, type ThemePreference } from "@/component/shared/app-theme";
import { cn } from "@/lib/utils";

export const APPEARANCE_OPTIONS: { value: ThemePreference; label: string; hint: string; icon: LucideIcon }[] = [
  { value: "light", label: "Light", hint: "Bright and clear", icon: Sun },
  { value: "dark", label: "Dark", hint: "Easier on the eyes at night", icon: Moon },
  { value: "system", label: "System", hint: "Match this device", icon: Monitor },
];

/**
 * Theme controls shared by the student and teacher portals. Wraps the shared
 * AppThemeProvider and briefly adds a class to <html> so colours cross-fade
 * instead of snapping (see `.app-theme-switching` in index.css).
 */
export function useThemeControls() {
  const { preference, resolved, setPreference } = useAppTheme();

  const apply = useCallback(
    (p: ThemePreference) => {
      const root = document.documentElement;
      root.classList.add("app-theme-switching");
      setPreference(p);
      window.setTimeout(() => root.classList.remove("app-theme-switching"), 320);
    },
    [setPreference]
  );

  const toggle = useCallback(() => apply(resolved === "dark" ? "light" : "dark"), [apply, resolved]);

  return { preference, resolved, setPreference: apply, toggle };
}

/** Sun/moon button for the top bar: one tap flips light ↔ dark. */
export function ThemeToggleButton({ className }: { className?: string }) {
  const { resolved, toggle } = useThemeControls();
  const dark = resolved === "dark";
  const label = dark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" onClick={toggle} aria-label={label} aria-pressed={dark} className={cn("overflow-hidden", className)}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={dark ? "moon" : "sun"}
              initial={{ y: 14, rotate: -60, opacity: 0 }}
              animate={{ y: 0, rotate: 0, opacity: 1 }}
              exit={{ y: -14, rotate: 60, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="flex"
            >
              {dark ? <Moon className="size-[18px]" /> : <Sun className="size-[18px]" />}
            </motion.span>
          </AnimatePresence>
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={8}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

/** Light / Dark / System cards (Settings page). */
export function AppearancePicker() {
  const { preference, setPreference } = useThemeControls();
  return (
    <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-3">
      {APPEARANCE_OPTIONS.map((o) => {
        const active = preference === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setPreference(o.value)}
            className={cn(
              "group relative flex flex-col overflow-hidden rounded-2xl border text-left transition-all",
              active ? "border-[var(--primary)] ring-2 ring-[var(--primary)]/25" : "border-[var(--border)] hover:border-[var(--primary)]/40"
            )}
          >
            {/* Mini preview of the shell in that theme */}
            <span
              aria-hidden
              className={cn(
                "flex h-16 gap-1.5 p-2",
                o.value === "light" && "bg-[#f4f6fe]",
                o.value === "dark" && "bg-[#0a0d24]",
                o.value === "system" && "bg-[linear-gradient(135deg,#f4f6fe_50%,#0a0d24_50%)]"
              )}
            >
              <span className={cn("w-4 rounded-md", o.value === "dark" ? "bg-[#12163a]" : "bg-[#ffffff]")} />
              <span className="flex flex-1 flex-col gap-1">
                <span className="h-3 rounded-md bg-[var(--primary)]" />
                <span className={cn("flex-1 rounded-md", o.value === "dark" ? "bg-[#12163a]" : "bg-[#ffffff]")} />
              </span>
            </span>
            <span className="flex items-center gap-2 border-t border-[var(--border)] bg-[var(--card)] px-3 py-2.5">
              <o.icon className="size-4 text-[var(--primary)]" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-[var(--foreground)]">{o.label}</span>
                <span className="hidden truncate text-[11px] text-[var(--muted-foreground)] sm:block">{o.hint}</span>
              </span>
              {active && <Check className="size-4 shrink-0 text-[var(--primary)]" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/** @deprecated alias kept for student components. */
export const useStudentTheme = useThemeControls;
