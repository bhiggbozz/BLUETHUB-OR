import { Link, useLocation, useNavigate } from "react-router-dom";
import { AlertTriangle, Check, ChevronDown, CloudUpload, LogOut, Menu, Plus, School, Search, WifiOff } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bluethub/ui-kit";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { PALETTE_SHORTCUT } from "@/hooks/useCommandPaletteHotkey";
import { cn } from "@/lib/utils";
import { APPEARANCE_OPTIONS, ThemeToggleButton, useThemeControls } from "@/component/shared/theme-toggle";
import { TEACHER_CREATE_ACTIONS } from "./command-palette";
import { matchTeacherNav } from "./nav-items";
import { formatBytes, usePendingUploads } from "./pending-uploads";
import { useTeacherIdentity } from "./use-teacher-identity";

interface TopBarProps {
  onOpenPalette: () => void;
  onRequestLogout: () => void;
}

const iconBtn =
  "relative flex size-10 items-center justify-center rounded-xl border border-[var(--tc-line)] bg-white text-[var(--tc-muted)] shadow-[var(--tc-shadow-sm)] outline-none transition-colors hover:border-[var(--tc-brand)]/30 hover:text-[var(--tc-brand)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] data-[state=open]:border-[var(--tc-brand)]/40 data-[state=open]:text-[var(--tc-brand)]";

/**
 * Desktop shell bar above every /teacher page. Mobile keeps each page's own
 * header (it owns the menu button via the `openMobileNav` outlet context), so
 * this only appears from `lg` up — no doubled headers on phones.
 */
export function TeacherTopBar({ onOpenPalette, onRequestLogout }: TopBarProps) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const me = useTeacherIdentity();
  const where = matchTeacherNav(pathname, search);
  const { stats } = usePendingUploads();
  const theme = useThemeControls();

  return (
    <header className="tc-topbar sticky top-0 z-30 hidden border-b border-[var(--tc-line)]/80 lg:block">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center gap-3 px-5">
        <div className="min-w-0 flex-1">
          <p className="tc-eyebrow truncate">{where.group}</p>
          <p className="tc-display truncate text-[17px] font-semibold text-[var(--tc-ink)]">{where.title}</p>
        </div>

        {!isOnline && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            <WifiOff className="size-3.5" />
            Offline
          </span>
        )}

        {stats.sessions > 0 && (
          <Link
            to="/teacher/pending-uploads"
            title={`${stats.sessions} session(s) waiting · ${formatBytes(stats.bytesWaiting)}`}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
              stats.failed > 0
                ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                : "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100",
            )}
          >
            {stats.failed > 0 ? <AlertTriangle className="size-3.5" /> : <CloudUpload className="size-3.5" />}
            {stats.failed > 0 ? `${stats.failed} upload${stats.failed === 1 ? "" : "s"} failed` : `${stats.sessions} to upload`}
          </Link>
        )}

        <button
          type="button"
          onClick={onOpenPalette}
          className="hidden h-10 w-72 items-center gap-2 rounded-xl border border-[var(--tc-line)] bg-white px-3 text-[13px] text-[var(--tc-subtle)] shadow-[var(--tc-shadow-sm)] outline-none transition-colors hover:border-[var(--tc-brand)]/30 focus-visible:ring-2 focus-visible:ring-[var(--ring)] xl:flex"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">Search pages & actions…</span>
          <span className="tc-kbd">{PALETTE_SHORTCUT}</span>
        </button>
        <button type="button" onClick={onOpenPalette} aria-label="Search pages" className={cn(iconBtn, "xl:hidden")}>
          <Search className="size-[18px]" />
        </button>

        <ThemeToggleButton className={iconBtn} />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex h-10 items-center gap-1.5 rounded-xl bg-[var(--tc-brand)] px-3.5 text-[13px] font-semibold text-white shadow-[0_10px_24px_-12px_rgba(41,35,130,0.8)] outline-none transition-colors hover:bg-[var(--tc-brand-hover)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2"
            >
              <Plus className="size-4" />
              Create
              <ChevronDown className="size-3.5 opacity-70" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="w-60 rounded-2xl p-1.5">
            <DropdownMenuLabel className="tc-eyebrow px-2 py-1.5">Start something new</DropdownMenuLabel>
            <DropdownMenuGroup>
              {TEACHER_CREATE_ACTIONS.map((a) => (
                <DropdownMenuItem key={a.path} onSelect={() => navigate(a.path)} className="gap-2.5 rounded-lg py-2 text-[13px]">
                  <a.icon className="size-4 text-[var(--tc-brand)]" />
                  {a.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="flex h-10 items-center gap-2 rounded-xl border border-[var(--tc-line)] bg-white pl-1 pr-2 shadow-[var(--tc-shadow-sm)] outline-none transition-colors hover:border-[var(--tc-brand)]/30 focus-visible:ring-2 focus-visible:ring-[var(--ring)] data-[state=open]:border-[var(--tc-brand)]/40"
            >
              <span className="flex size-8 items-center justify-center rounded-lg bg-[var(--tc-accent)] text-[11px] font-bold text-[var(--tc-brand-deep)]">
                {me.initials}
              </span>
              <ChevronDown className="size-3.5 text-[var(--tc-subtle)]" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="w-64 rounded-2xl p-1.5">
            <div className="px-2.5 py-2">
              <p className="truncate text-sm font-semibold text-[var(--tc-ink)]">{me.fullName}</p>
              <p className="text-xs text-[var(--tc-muted)]">{me.roleLabel}</p>
              {me.classNames.length > 0 && (
                <p className="mt-1 truncate text-xs text-[var(--tc-subtle)]">{me.classNames.join(" · ")}</p>
              )}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => navigate("/teacher/module")} className="gap-2.5 rounded-lg py-2 text-[13px]">
              <School className="size-4 text-[var(--tc-brand)]" />
              My Classroom
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => navigate("/teacher/pending-uploads")} className="gap-2.5 rounded-lg py-2 text-[13px]">
              <CloudUpload className="size-4 text-[var(--tc-brand)]" />
              Pending uploads
              {stats.sessions > 0 && (
                <span className="ml-auto rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-700">{stats.sessions}</span>
              )}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="tc-eyebrow px-2 pb-1 pt-1.5">Appearance</DropdownMenuLabel>
            <div role="radiogroup" aria-label="Appearance" className="grid grid-cols-3 gap-1 px-1 pb-1">
              {APPEARANCE_OPTIONS.map((o) => {
                const active = theme.preference === o.value;
                return (
                  <DropdownMenuItem
                    key={o.value}
                    role="radio"
                    aria-checked={active}
                    onSelect={(e) => {
                      e.preventDefault();
                      theme.setPreference(o.value);
                    }}
                    className={cn(
                      "relative flex cursor-pointer flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11.5px] font-medium",
                      active ? "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]" : "text-[var(--tc-muted)]",
                    )}
                  >
                    <o.icon className="size-4" />
                    {o.label}
                    {active && <Check className="absolute right-1 top-1 size-3" />}
                  </DropdownMenuItem>
                );
              })}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onRequestLogout} className="gap-2.5 rounded-lg py-2 text-[13px] text-rose-600 focus:text-rose-700">
              <LogOut className="size-4" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

/**
 * Phone/tablet header for pages built on the new shell (dashboards). Older
 * pages render their own; this is the shared replacement as they're migrated.
 */
export function TeacherMobileHeader({
  title,
  onOpenNav,
  actions,
}: {
  title: string;
  onOpenNav?: () => void;
  actions?: React.ReactNode;
}) {
  return (
    <div className="tc-rail flex items-center gap-2 rounded-2xl px-2 py-2 lg:hidden">
      {onOpenNav && (
        <button
          type="button"
          onClick={onOpenNav}
          aria-label="Open navigation"
          className="flex size-10 items-center justify-center rounded-xl text-white/85 hover:bg-white/10"
        >
          <Menu className="size-5" />
        </button>
      )}
      <span className="tc-display flex-1 truncate text-[15px] font-semibold text-white">{title}</span>
      {actions}
      <ThemeToggleButton className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white/85 outline-none hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/50" />
    </div>
  );
}
