import { useEffect, useMemo, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import toast from "react-hot-toast";
import { ChevronDown, LogOut, PanelLeftClose, PanelLeftOpen, Search, WifiOff } from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@bluethub/ui-kit";
import bluethub from "@/assets/png/bluethub.png";
import { cn } from "@/lib/utils";
import { localData } from "@/utils";
import { quick, springy } from "@/utils/motion";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { STUDENT_NAV, type StudentNavItem } from "./shell/nav-items";
import { useStudentIdentity } from "./shell/use-student-identity";
import { PALETTE_SHORTCUT } from "./shell/command-palette";

const COLLAPSE_KEY = "navVNextT";
const OFFLINE_MSG = "This needs an internet connection";

interface NavProps {
  collapsed: boolean;
  /** Distinguishes the rail from the mobile sheet so their active pills animate independently. */
  layoutScope: string;
  onExpand?: () => void;
  onNavigate?: () => void;
}

// ── Item row (shared look for links, dropdown triggers and "soon" items) ─────
function ItemRow({
  icon: Icon,
  label,
  active,
  collapsed,
  layoutScope,
  trailing,
}: {
  icon: StudentNavItem["icon"];
  label: string;
  active: boolean;
  collapsed: boolean;
  layoutScope: string;
  trailing?: React.ReactNode;
}) {
  return (
    <>
      {active && (
        <motion.span
          layoutId={`st-nav-pill-${layoutScope}`}
          transition={springy}
          className="absolute inset-0 rounded-xl bg-gradient-to-r from-[#4F61E8] to-[#5f6ef0] shadow-[0_8px_20px_-10px_rgba(79,97,232,0.9)]"
        />
      )}
      <Icon
        className={cn(
          "relative size-[18px] shrink-0 transition-colors",
          active ? "text-white" : "text-[var(--st-subtle)] group-hover:text-[var(--st-brand-fg)]"
        )}
        strokeWidth={active ? 2.2 : 1.9}
      />
      {!collapsed && (
        <span
          className={cn(
            "relative min-w-0 flex-1 truncate text-[13px]",
            active ? "font-semibold text-white" : "font-medium text-[var(--st-muted)] group-hover:text-[var(--st-text)]"
          )}
        >
          {label}
        </span>
      )}
      {!collapsed && trailing}
    </>
  );
}

function WithTooltip({ show, label, children }: { show: boolean; label: string; children: React.ReactElement }) {
  if (!show) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

const rowClass = (collapsed: boolean) =>
  cn(
    "group relative flex w-full items-center gap-3 rounded-xl text-left transition-colors",
    collapsed ? "mx-auto size-11 justify-center" : "h-10 px-3",
    "hover:bg-[var(--st-brand-softer)]"
  );

// ── A flat link ──────────────────────────────────────────────────────────────
function FlatLink({ item, collapsed, layoutScope, onNavigate, isOnline }: NavProps & { item: StudentNavItem; isOnline: boolean }) {
  if (item.comingSoon) {
    return (
      <WithTooltip show={collapsed} label={`${item.name} · coming soon`}>
        <div aria-disabled="true" className={cn(rowClass(collapsed), "cursor-not-allowed opacity-55 hover:bg-transparent")}>
          <ItemRow
            icon={item.icon}
            label={item.name}
            active={false}
            collapsed={collapsed}
            layoutScope={layoutScope}
            trailing={
              <span className="rounded-full bg-[var(--st-brand-soft)] px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-[var(--st-brand-fg)]">
                Soon
              </span>
            }
          />
        </div>
      </WithTooltip>
    );
  }

  const blocked = !!item.requiresOnline && !isOnline;
  return (
    <WithTooltip show={collapsed} label={item.name}>
      <NavLink
        to={item.path!}
        end={item.path === "/student"}
        aria-disabled={blocked || undefined}
        onClick={(e) => {
          if (blocked) {
            e.preventDefault();
            toast.error(OFFLINE_MSG);
            return;
          }
          onNavigate?.();
        }}
        className={cn(rowClass(collapsed), blocked && "opacity-55")}
      >
        {({ isActive }) => (
          <ItemRow
            icon={item.icon}
            label={item.name}
            active={isActive}
            collapsed={collapsed}
            layoutScope={layoutScope}
            trailing={blocked ? <WifiOff className="relative size-3.5 text-[var(--st-faint)]" /> : undefined}
          />
        )}
      </NavLink>
    </WithTooltip>
  );
}

// ── An expandable section (e.g. Assessments → 4 children) ───────────────────
function SectionLink({
  item,
  collapsed,
  layoutScope,
  onNavigate,
  onExpand,
  isOnline,
  open,
  onToggle,
  containsActive,
}: NavProps & { item: StudentNavItem; isOnline: boolean; open: boolean; onToggle: () => void; containsActive: boolean }) {
  // Collapsed rail: the parent row is "active" when you're anywhere inside it.
  const showActive = collapsed && containsActive;
  return (
    <div>
      <WithTooltip show={collapsed} label={item.name}>
        <button
          type="button"
          aria-expanded={!collapsed ? open : undefined}
          onClick={() => {
            if (collapsed) {
              onExpand?.();
              if (!open) onToggle();
              return;
            }
            onToggle();
          }}
          className={rowClass(collapsed)}
        >
          <ItemRow
            icon={item.icon}
            label={item.name}
            active={showActive}
            collapsed={collapsed}
            layoutScope={layoutScope}
            trailing={
              <span className="relative flex items-center gap-1.5">
                {containsActive && !open && <span className="size-1.5 rounded-full bg-[#4F61E8]" />}
                <ChevronDown
                  className={cn("size-4 text-[var(--st-faint)] transition-transform duration-200", open ? "rotate-0" : "-rotate-90")}
                />
              </span>
            }
          />
        </button>
      </WithTooltip>

      <AnimatePresence initial={false}>
        {!collapsed && open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={quick}
            className="overflow-hidden"
          >
            <div className="relative ml-[22px] mt-0.5 mb-1 space-y-0.5 border-l border-[var(--st-line)] pl-3">
              {item.children!.map((child) => {
                const blocked = !!child.requiresOnline && !isOnline;
                return (
                  <NavLink
                    key={child.path}
                    to={child.path}
                    end
                    aria-disabled={blocked || undefined}
                    onClick={(e) => {
                      if (blocked) {
                        e.preventDefault();
                        toast.error(OFFLINE_MSG);
                        return;
                      }
                      onNavigate?.();
                    }}
                    className={({ isActive }) =>
                      cn(
                        "relative flex h-8 items-center rounded-lg px-2.5 text-[12.5px] transition-colors",
                        isActive
                          ? "bg-[var(--st-brand-soft)] font-semibold text-[var(--st-brand-ink)] before:absolute before:-left-[13px] before:h-4 before:w-[2px] before:rounded-full before:bg-[#4F61E8]"
                          : "font-medium text-[var(--st-muted)] hover:bg-[var(--st-brand-softer)] hover:text-[var(--st-text)]",
                        blocked && "opacity-55"
                      )
                    }
                  >
                    {child.name}
                  </NavLink>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Shared nav body (rail + mobile sheet) ───────────────────────────────────
function StudentNavBody({ collapsed, layoutScope, onExpand, onNavigate }: NavProps) {
  const { pathname } = useLocation();
  const isOnline = useOnlineStatus();
  const lower = pathname.toLowerCase();

  // Whichever section contains the current route, so deep links (bookmark,
  // refresh, back button) open on the section you're already in.
  const activeSection = useMemo(() => {
    for (const group of STUDENT_NAV) {
      for (const item of group.items) {
        if (item.children?.some((c) => lower === c.path.toLowerCase() || lower.startsWith(`${c.path.toLowerCase()}/`))) {
          return item.name;
        }
      }
    }
    return null;
  }, [lower]);

  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(activeSection ? [activeSection] : []));
  useEffect(() => {
    if (activeSection) setExpanded((prev) => (prev.has(activeSection) ? prev : new Set(prev).add(activeSection)));
  }, [activeSection]);

  const toggle = (name: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  return (
    <LayoutGroup id={layoutScope}>
      <nav aria-label="Student navigation" className="flex flex-col gap-5 pb-4">
        {STUDENT_NAV.map((group) => (
          <section key={group.label} className={collapsed ? "px-2" : "px-3"}>
            {collapsed ? (
              <div className="mx-auto mb-2 h-px w-6 bg-[var(--st-line)]" />
            ) : (
              <p className="st-eyebrow mb-1.5 px-3">{group.label}</p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) =>
                item.children ? (
                  <SectionLink
                    key={item.name}
                    item={item}
                    collapsed={collapsed}
                    layoutScope={layoutScope}
                    onExpand={onExpand}
                    onNavigate={onNavigate}
                    isOnline={isOnline}
                    open={expanded.has(item.name)}
                    onToggle={() => toggle(item.name)}
                    containsActive={activeSection === item.name}
                  />
                ) : (
                  <FlatLink
                    key={item.name}
                    item={item}
                    collapsed={collapsed}
                    layoutScope={layoutScope}
                    onNavigate={onNavigate}
                    isOnline={isOnline}
                  />
                )
              )}
            </div>
          </section>
        ))}
      </nav>
    </LayoutGroup>
  );
}

// ── Identity footer ──────────────────────────────────────────────────────────
function IdentityFooter({
  collapsed,
  onRequestLogout,
  onNavigate,
}: {
  collapsed: boolean;
  onRequestLogout: () => void;
  onNavigate?: () => void;
}) {
  const me = useStudentIdentity();

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-2 border-t border-[var(--st-line)] py-3">
        <WithTooltip show label={`${me.fullName} · profile`}>
          <NavLink to="/student/profile" onClick={onNavigate} className="rounded-full">
            <Avatar className="size-9 ring-2 ring-[var(--st-surface)] shadow">
              {me.profileImage && <AvatarImage src={me.profileImage} alt="" className="object-cover" />}
              <AvatarFallback className="bg-[var(--st-brand-soft)] text-[11px] font-semibold text-[var(--st-brand-ink)]">{me.initials}</AvatarFallback>
            </Avatar>
          </NavLink>
        </WithTooltip>
        <WithTooltip show label="Log out">
          <button
            type="button"
            onClick={onRequestLogout}
            aria-label="Log out"
            className="flex size-9 items-center justify-center rounded-xl text-rose-600 transition-colors hover:bg-rose-50"
          >
            <LogOut className="size-[18px]" />
          </button>
        </WithTooltip>
      </div>
    );
  }

  return (
    <div className="border-t border-[var(--st-line)] p-3">
      <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--st-line)] bg-white p-2 shadow-[var(--st-shadow-sm)]">
        <NavLink to="/student/profile" onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl">
          <Avatar className="size-9">
            {me.profileImage && <AvatarImage src={me.profileImage} alt="" className="object-cover" />}
            <AvatarFallback className="bg-[var(--st-brand-soft)] text-[11px] font-semibold text-[var(--st-brand-ink)]">{me.initials}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold capitalize text-[var(--st-text)]">{me.fullName}</p>
            <p className="truncate text-[11px] text-[var(--st-subtle)]">{me.className ?? "Student"}</p>
          </div>
        </NavLink>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onRequestLogout}
              aria-label="Log out"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[var(--st-subtle)] transition-colors hover:bg-rose-50 hover:text-rose-600"
            >
              <LogOut className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">Log out</TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
}

function Brand() {
  const { school } = useStudentIdentity();
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <img src={school?.logoUrl || bluethub} alt="" className="size-8 shrink-0 rounded-full object-contain" />
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold text-[var(--st-text)]">{school?.schoolName || "Bluethub"}</p>
        <p className="text-[10.5px] font-medium text-[var(--st-brand-fg)]">Student portal</p>
      </div>
    </div>
  );
}

function SearchTrigger({ collapsed, onOpenPalette }: { collapsed: boolean; onOpenPalette: () => void }) {
  if (collapsed) {
    return (
      <WithTooltip show label={`Search (${PALETTE_SHORTCUT})`}>
        <button
          type="button"
          onClick={onOpenPalette}
          aria-label="Search pages"
          className="mx-auto flex size-11 items-center justify-center rounded-xl border border-[var(--st-line)] bg-white text-[var(--st-subtle)] transition-colors hover:text-[var(--st-brand-fg)]"
        >
          <Search className="size-[18px]" />
        </button>
      </WithTooltip>
    );
  }
  return (
    <button
      type="button"
      onClick={onOpenPalette}
      className="flex h-10 w-full items-center gap-2.5 rounded-xl border border-[var(--st-line)] bg-white px-3 text-left text-[13px] text-[var(--st-subtle)] shadow-[var(--st-shadow-sm)] transition-colors hover:border-[#4F61E8]/40"
    >
      <Search className="size-4" />
      <span className="flex-1">Search pages…</span>
      <span className="st-kbd">{PALETTE_SHORTCUT}</span>
    </button>
  );
}

// ── Desktop rail ─────────────────────────────────────────────────────────────
interface ShellNavProps {
  onOpenPalette: () => void;
  onRequestLogout: () => void;
}

const StudentSideBar = ({ onOpenPalette, onRequestLogout }: ShellNavProps) => {
  const [collapsed, setCollapsedState] = useState<boolean>(() => localData.retrieve<boolean>(COLLAPSE_KEY) ?? false);
  const setCollapsed = (v: boolean) => {
    setCollapsedState(v);
    localData.save(COLLAPSE_KEY, v);
  };

  return (
    <motion.aside
      animate={{ width: collapsed ? 80 : 268 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="st-rail relative hidden h-full shrink-0 flex-col overflow-hidden lg:flex"
    >
      <div className={cn("flex h-16 shrink-0 items-center", collapsed ? "justify-center px-2" : "justify-between px-4")}>
        {!collapsed && <Brand />}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-[var(--st-subtle)] transition-colors hover:bg-[var(--st-brand-softer)] hover:text-[var(--st-brand-fg)]"
            >
              {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8}>
            {collapsed ? "Expand sidebar" : "Collapse sidebar"}
          </TooltipContent>
        </Tooltip>
      </div>

      <div className={cn("pb-4", collapsed ? "px-2" : "px-4")}>
        <SearchTrigger collapsed={collapsed} onOpenPalette={onOpenPalette} />
      </div>

      <div className="st-scroll flex-1 overflow-x-hidden overflow-y-auto">
        <StudentNavBody collapsed={collapsed} layoutScope="rail" onExpand={() => setCollapsed(false)} />
      </div>

      <IdentityFooter collapsed={collapsed} onRequestLogout={onRequestLogout} />
    </motion.aside>
  );
};

// ── Mobile sheet ─────────────────────────────────────────────────────────────
export function MobileStudentNav({
  open,
  onOpenChange,
  onOpenPalette,
  onRequestLogout,
}: ShellNavProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const close = () => onOpenChange(false);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="student-ui flex w-[86vw] max-w-[300px] flex-col gap-0 border-r-0 bg-white p-0">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <SheetDescription className="sr-only">Student portal pages</SheetDescription>
        <div className="flex h-16 shrink-0 items-center px-4 pr-12">
          <Brand />
        </div>
        <div className="px-4 pb-4">
          <SearchTrigger
            collapsed={false}
            onOpenPalette={() => {
              close();
              onOpenPalette();
            }}
          />
        </div>
        <div className="st-scroll flex-1 overflow-y-auto">
          <StudentNavBody collapsed={false} layoutScope="sheet" onNavigate={close} />
        </div>
        <IdentityFooter
          collapsed={false}
          onNavigate={close}
          onRequestLogout={() => {
            close();
            onRequestLogout();
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

export default StudentSideBar;
