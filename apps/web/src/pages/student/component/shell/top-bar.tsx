import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, Check, ChevronDown, LogOut, Menu, Search, WifiOff } from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@bluethub/ui-kit";
import { useNotifications } from "@/hooks/useNotifications";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import type { NotificationDto } from "@/services/notifications";
import NotificationPanel from "../notification";
import { STUDENT_ACCOUNT_LINKS, matchStudentNav } from "./nav-items";
import { useStudentIdentity } from "./use-student-identity";
import { PALETTE_SHORTCUT } from "./command-palette";
import { APPEARANCE_OPTIONS, ThemeToggleButton, useStudentTheme } from "@/component/shared/theme-toggle";

interface TopBarProps {
  onOpenNav: () => void;
  onOpenPalette: () => void;
  onRequestLogout: () => void;
}

const iconBtn =
  "relative flex size-10 items-center justify-center rounded-xl border border-[var(--st-line)] bg-white text-[var(--st-muted)] shadow-[var(--st-shadow-sm)] transition-colors hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)] data-[state=open]:border-[#4F61E8]/50 data-[state=open]:text-[var(--st-brand-fg)]";

/** Sticky header on every student page: where you are, search, notifications, account. */
export function StudentTopBar({ onOpenNav, onOpenPalette, onRequestLogout }: TopBarProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const me = useStudentIdentity();
  const where = matchStudentNav(pathname);
  const { items, unreadCount, markRead, markAllRead } = useNotifications();
  const theme = useStudentTheme();

  const openNotification = (n: NotificationDto) => {
    if (n.entityType === "ParentQuiz" && n.entityId) navigate(`/student/parent-quiz/${n.entityId}`);
    else if (n.entityType === "LiveClass") navigate("/student/live-class");
  };

  return (
    <header className="st-topbar sticky top-0 z-30 border-b border-[var(--st-line)]/70">
      <div className="mx-auto flex h-16 w-full max-w-[1320px] items-center gap-3 px-3 sm:px-5 lg:px-8">
        <button type="button" onClick={onOpenNav} aria-label="Open navigation" className={`${iconBtn} lg:hidden`}>
          <Menu className="size-[18px]" />
        </button>

        <div className="min-w-0 flex-1">
          <p className="st-eyebrow hidden truncate sm:block">{where.group}</p>
          <p className="truncate text-[15px] font-semibold text-[var(--st-text)] sm:text-base">{where.title}</p>
        </div>

        {!isOnline && (
          <span className="hidden items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 sm:inline-flex">
            <WifiOff className="size-3.5" />
            Offline
          </span>
        )}

        <button
          type="button"
          onClick={onOpenPalette}
          className="hidden h-10 w-56 items-center gap-2 rounded-xl border border-[var(--st-line)] bg-white px-3 text-[13px] text-[var(--st-subtle)] shadow-[var(--st-shadow-sm)] transition-colors hover:border-[#4F61E8]/40 md:flex lg:hidden xl:flex"
        >
          <Search className="size-4" />
          <span className="flex-1 text-left">Search pages…</span>
          <span className="st-kbd">{PALETTE_SHORTCUT}</span>
        </button>
        <button type="button" onClick={onOpenPalette} aria-label="Search pages" className={`${iconBtn} md:hidden`}>
          <Search className="size-[18px]" />
        </button>

        <ThemeToggleButton className={iconBtn} />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
              className={iconBtn}
            >
              <Bell className="size-[18px]" />
              {unreadCount > 0 && (
                <span className="st-num absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#E924A1] px-1 text-[10px] font-bold text-white ring-2 ring-[var(--st-surface)]">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="w-[min(92vw,380px)] rounded-2xl p-0">
            <NotificationPanel
              items={items}
              unreadCount={unreadCount}
              onMarkRead={markRead}
              onMarkAllRead={markAllRead}
              onOpen={openNotification}
            />
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="flex h-10 items-center gap-2 rounded-xl border border-[var(--st-line)] bg-white pl-1 pr-1 shadow-[var(--st-shadow-sm)] transition-colors hover:border-[#4F61E8]/40 sm:pr-2.5 data-[state=open]:border-[#4F61E8]/50"
            >
              <Avatar className="size-8">
                {me.profileImage && <AvatarImage src={me.profileImage} alt="" className="object-cover" />}
                <AvatarFallback className="bg-[var(--st-brand-soft)] text-[11px] font-semibold text-[var(--st-brand-ink)]">{me.initials}</AvatarFallback>
              </Avatar>
              <span className="hidden max-w-[120px] truncate text-[13px] font-medium capitalize text-[var(--st-text)] sm:block">
                {me.firstName}
              </span>
              <ChevronDown className="hidden size-4 text-[var(--st-faint)] sm:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="w-64 rounded-2xl p-1.5">
            <DropdownMenuLabel className="flex items-center gap-3 px-2 py-2">
              <Avatar className="size-10">
                {me.profileImage && <AvatarImage src={me.profileImage} alt="" className="object-cover" />}
                <AvatarFallback className="bg-[var(--st-brand-soft)] text-xs font-semibold text-[var(--st-brand-ink)]">{me.initials}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold capitalize text-[var(--st-text)]">{me.fullName}</p>
                <p className="truncate text-xs font-normal text-[var(--st-subtle)]">{me.className ?? "Student"}</p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              {STUDENT_ACCOUNT_LINKS.map((link) => {
                const Icon = link.icon;
                return (
                  <DropdownMenuItem key={link.path} asChild className="cursor-pointer gap-2.5 rounded-lg px-2 py-2 text-[13px]">
                    <Link to={link.path}>
                      <Icon className="size-4 text-[var(--st-subtle)]" />
                      {link.name}
                    </Link>
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="px-2 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--st-faint)]">Appearance</DropdownMenuLabel>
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
                    className={`relative flex cursor-pointer flex-col items-center gap-1 rounded-lg px-1 py-2 text-[11.5px] font-medium ${
                      active ? "bg-[var(--st-brand-soft)] text-[var(--st-brand-ink)]" : "text-[var(--st-muted)]"
                    }`}
                  >
                    <o.icon className="size-4" />
                    {o.label}
                    {active && <Check className="absolute right-1 top-1 size-3" />}
                  </DropdownMenuItem>
                );
              })}
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={onRequestLogout}
              className="cursor-pointer gap-2.5 rounded-lg px-2 py-2 text-[13px] text-rose-600 focus:bg-rose-50 focus:text-rose-700"
            >
              <LogOut className="size-4 text-rose-600" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
