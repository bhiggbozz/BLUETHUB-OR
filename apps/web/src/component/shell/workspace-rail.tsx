import { useEffect, useMemo, useState } from "react";
import { NavLink, useLocation, useMatch } from "react-router-dom";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { ChevronDown, LogOut, PanelLeftClose, PanelLeftOpen, Search, Settings, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@bluethub/ui-kit";
import bluethubLogo from "@/assets/png/bluethub.png";
import { ThemeToggleButton } from "@/component/shared/theme-toggle";
import { PALETTE_SHORTCUT } from "@/hooks/useCommandPaletteHotkey";
import { cn } from "@/lib/utils";
import { localData } from "@/utils";
import { quick, springy } from "@/utils/motion";
import {
  activeItemName,
  isChildPathActive,
  visibleChildren,
  visibleNav,
  type WorkspaceNavGroup,
  type WorkspaceNavItem,
} from "./workspace-nav";

/*
 * The indigo rail shared by the staff workspaces (teacher + admin): collapsible
 * desktop rail and a mobile sheet that render the same nav body. Each portal
 * passes its own nav data, identity and settings entry; styling comes from the
 * `tc-*` tokens (pages/teacher/theme/teacher.css).
 *
 * The active-row lens and logo tile use `bg-[#fff]`, not `bg-white`: the portal
 * dark-mode remap in index.css turns `.bg-white` into the dark surface colour,
 * which would hide the chestnut text on the lens.
 */

export interface WorkspaceIdentity {
  fullName: string;
  initials: string;
  roleName?: string;
  roleLabel: string;
  /** Small chips under the name (classes for teachers, access level for admins). */
  chips: string[];
  /** Shown instead of chips when there are none. */
  emptyChipsLabel: string;
  schoolName: string;
  schoolLogo?: string;
}

export interface WorkspaceRailConfig {
  nav: WorkspaceNavGroup[];
  identity: WorkspaceIdentity;
  /** Exact-match path for the home link (so it isn't "active" on every page). */
  homePath: string;
  /** Second line under the school name, e.g. "Teacher space". */
  spaceLabel: string;
  /** Accessible name for the <nav>. */
  navLabel: string;
  /** localStorage key for the collapsed state. */
  collapseKey: string;
  /** Unique prefix for shared-layout animation ids. */
  idPrefix: string;
  /** Footer settings entry: a real link, a "coming soon" placeholder, or nothing. */
  settings: { path: string } | "soon" | null;
}

interface ShellActions {
  onOpenPalette: () => void;
  onRequestLogout: () => void;
}

// ── Collapsed-mode tooltip wrapper ───────────────────────────────────────────
function RailTip({ show, label, children }: { show: boolean; label: string; children: React.ReactElement }) {
  if (!show) return children;
  return (
    <Tooltip delayDuration={150}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10} className="bg-[var(--tc-ink)] font-medium">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

const itemBase =
  "group relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60";

// ── Single nav row ───────────────────────────────────────────────────────────
function NavRow({
  item,
  homePath,
  collapsed,
  open,
  onToggle,
  onNavigate,
  roleName,
  indicatorId,
}: {
  item: WorkspaceNavItem;
  homePath: string;
  collapsed: boolean;
  open: boolean;
  onToggle: () => void;
  onNavigate?: () => void;
  roleName?: string;
  indicatorId: string;
}) {
  const { pathname, search } = useLocation();
  // Leaf links compute "active" here and pass NavLink a plain string className:
  // in the collapsed rail the link sits inside a Radix TooltipTrigger (Slot),
  // which merges className as strings and would mangle NavLink's function form.
  const leafMatch = useMatch({ path: item.path ?? "/__no-route__", end: item.path === homePath });
  const Icon = item.icon;

  if (item.disabled) {
    return (
      <div aria-disabled="true" className={cn(itemBase, "cursor-not-allowed text-white/35", collapsed && "justify-center px-0")}>
        <Icon className="size-[18px] shrink-0" />
        {!collapsed && <span className="truncate">{item.name}</span>}
      </div>
    );
  }

  // Leaf link — the active row gets a white "lens" that glides between rows.
  if (!item.children) {
    return (
      <RailTip show={collapsed} label={item.name}>
        <NavLink
          to={item.path!}
          end={item.path === homePath}
          onClick={onNavigate}
          className={cn(
            itemBase,
            leafMatch ? "text-[#292382]" : "text-white/72 hover:bg-white/8 hover:text-white",
            collapsed && "justify-center px-0",
          )}
        >
          {leafMatch && (
            <motion.span
              layoutId={indicatorId}
              transition={springy}
              className="absolute inset-0 rounded-xl bg-[#fff] shadow-[0_8px_24px_-10px_rgba(0,0,0,0.55)]"
            />
          )}
          <Icon className="relative size-[18px] shrink-0" />
          {!collapsed && <span className="relative truncate">{item.name}</span>}
        </NavLink>
      </RailTip>
    );
  }

  // Group with children — accordion; highlighted while any child route is open.
  const children = visibleChildren(item, roleName);
  const containsActive = children.some((c) => isChildPathActive(c.path, pathname, search));

  return (
    <div>
      <RailTip show={collapsed} label={item.name}>
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open && !collapsed}
          className={cn(
            itemBase,
            containsActive ? "bg-white/12 text-white" : "text-white/72 hover:bg-white/8 hover:text-white",
            collapsed ? "justify-center px-0" : "justify-between",
          )}
        >
          <span className="flex min-w-0 items-center gap-3">
            <Icon className="size-[18px] shrink-0" />
            {!collapsed && <span className="truncate">{item.name}</span>}
          </span>
          {!collapsed && (
            <ChevronDown className={cn("size-4 shrink-0 opacity-60 transition-transform duration-200", open && "rotate-180")} />
          )}
          {collapsed && containsActive && <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-[var(--tc-accent)]" />}
        </button>
      </RailTip>

      <AnimatePresence initial={false}>
        {open && !collapsed && (
          <motion.ul
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={quick}
            className="ml-[21px] overflow-hidden border-l border-white/12 pl-3"
          >
            {children.map((child) => {
              if (child.disabled) {
                return (
                  <li key={child.path}>
                    <span
                      aria-disabled="true"
                      className="flex cursor-not-allowed items-center justify-between rounded-lg px-2.5 py-1.5 text-[12.5px] text-white/30"
                    >
                      {child.name}
                      <span className="rounded-full border border-white/15 px-1.5 text-[9.5px] font-semibold uppercase tracking-wider">Soon</span>
                    </span>
                  </li>
                );
              }
              const active = isChildPathActive(child.path, pathname, search);
              return (
                <li key={child.path} className="py-[1px] first:pt-1 last:pb-1">
                  <NavLink
                    to={child.path}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60",
                      active ? "bg-white/14 font-semibold text-white" : "text-white/60 hover:bg-white/6 hover:text-white",
                    )}
                  >
                    {active && <span className="absolute -left-[17px] h-4 w-[3px] rounded-full bg-[var(--tc-accent)]" />}
                    {child.name}
                  </NavLink>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Shared nav body (desktop rail + mobile sheet) ────────────────────────────
function NavBody({
  config,
  collapsed,
  onNavigate,
  onExpand,
  onOpenPalette,
  onRequestLogout,
  indicatorId,
}: ShellActions & {
  config: WorkspaceRailConfig;
  collapsed: boolean;
  onNavigate?: () => void;
  onExpand?: () => void;
  indicatorId: string;
}) {
  const { pathname } = useLocation();
  const me = config.identity;
  const nav = useMemo(() => visibleNav(config.nav, me.roleName), [config.nav, me.roleName]);
  const owner = activeItemName(nav, pathname);
  const [openGroup, setOpenGroup] = useState<string | null>(owner);
  const settingsMatch = useMatch({ path: typeof config.settings === "object" && config.settings ? config.settings.path : "/__none__", end: false });

  // Deep links / back button: open whichever group owns the current route.
  useEffect(() => {
    if (owner) setOpenGroup(owner);
  }, [owner]);

  const toggle = (name: string) => {
    if (collapsed) {
      // A collapsed rail can't show sub-links — expand it and open the group.
      onExpand?.();
      setOpenGroup(name);
      return;
    }
    setOpenGroup((prev) => (prev === name ? null : name));
  };

  return (
    <>
      {/* Search */}
      <div className={cn("px-3 pb-2", collapsed && "px-2")}>
        <RailTip show={collapsed} label={`Search  ${PALETTE_SHORTCUT}`}>
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Search pages"
            className={cn(
              "flex h-10 w-full items-center gap-2.5 rounded-xl border border-white/10 bg-white/6 px-3 text-[13px] text-white/55 outline-none transition-colors hover:border-white/20 hover:bg-white/10 hover:text-white/80 focus-visible:ring-2 focus-visible:ring-white/60",
              collapsed && "justify-center px-0",
            )}
          >
            <Search className="size-4 shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">Search…</span>
                <span className="rounded-md border border-white/15 px-1.5 text-[10px] font-semibold leading-[18px] text-white/50">{PALETTE_SHORTCUT}</span>
              </>
            )}
          </button>
        </RailTip>
      </div>

      {/* Navigation */}
      <nav aria-label={config.navLabel} className={cn("tc-rail-scroll flex-1 overflow-y-auto overflow-x-hidden pb-3", collapsed ? "px-2" : "px-3")}>
        <LayoutGroup id={indicatorId}>
          {nav.map((group, gi) => (
            <section key={group.label} className={cn(gi > 0 && "mt-4")}>
              {collapsed ? (
                gi > 0 && <div className="mx-2 mb-3 border-t border-white/10" />
              ) : (
                <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/38">{group.label}</p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <NavRow
                    key={item.name}
                    item={item}
                    homePath={config.homePath}
                    collapsed={collapsed}
                    open={openGroup === item.name}
                    onToggle={() => toggle(item.name)}
                    onNavigate={onNavigate}
                    roleName={me.roleName}
                    indicatorId={`${indicatorId}-lens`}
                  />
                ))}
              </div>
            </section>
          ))}
        </LayoutGroup>
      </nav>

      {/* Footer: who's signed in + account actions */}
      <div className={cn("shrink-0 border-t border-white/10 p-3", collapsed && "px-2")}>
        {!collapsed && (
          <div className="mb-2 rounded-2xl border border-white/10 bg-white/[0.06] p-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--tc-accent)] text-xs font-bold text-[#19145a]">
                {me.initials}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-white">{me.fullName}</p>
                <p className="truncate text-[11px] text-white/55">{me.roleLabel}</p>
              </div>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1">
              {me.chips.length === 0 ? (
                <span className="text-[11px] text-white/45">{me.emptyChipsLabel}</span>
              ) : (
                <>
                  {me.chips.slice(0, 3).map((c) => (
                    <span key={c} className="rounded-md bg-white/12 px-1.5 py-0.5 text-[10.5px] font-semibold text-white/85">
                      {c}
                    </span>
                  ))}
                  {me.chips.length > 3 && <span className="rounded-md px-1 py-0.5 text-[10.5px] text-white/55">+{me.chips.length - 3}</span>}
                </>
              )}
            </div>
          </div>
        )}

        <div className={cn("flex gap-1", collapsed && "flex-col items-center")}>
          {collapsed ? (
            <RailTip show label={`${me.fullName} · ${me.roleLabel}`}>
              <span
                tabIndex={0}
                aria-label={`${me.fullName}, ${me.roleLabel}`}
                className="mb-1 flex size-9 items-center justify-center rounded-full bg-[var(--tc-accent)] text-[11px] font-bold text-[#19145a] outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              >
                {me.initials}
              </span>
            </RailTip>
          ) : config.settings === "soon" ? (
            <span
              aria-disabled="true"
              title="Coming soon"
              className="flex h-9 flex-1 cursor-not-allowed items-center gap-2 rounded-xl px-3 text-[12.5px] text-white/35"
            >
              <Settings className="size-4" /> Settings
              <span className="ml-auto rounded-full border border-white/15 px-1.5 text-[9.5px] font-semibold uppercase tracking-wider">Soon</span>
            </span>
          ) : config.settings ? (
            <NavLink
              to={config.settings.path}
              onClick={onNavigate}
              className={cn(
                "flex h-9 flex-1 items-center gap-2 rounded-xl px-3 text-[12.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60",
                settingsMatch ? "bg-white/14 text-white" : "text-white/70 hover:bg-white/8 hover:text-white",
              )}
            >
              <Settings className="size-4" /> Settings
            </NavLink>
          ) : (
            <span className="flex-1" />
          )}
          {collapsed && config.settings && typeof config.settings === "object" && (
            <RailTip show label="Settings">
              <NavLink
                to={config.settings.path}
                aria-label="Settings"
                className={cn(
                  "flex size-9 items-center justify-center rounded-xl outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60",
                  settingsMatch ? "bg-white/14 text-white" : "text-white/70 hover:bg-white/8 hover:text-white",
                )}
              >
                <Settings className="size-4" />
              </NavLink>
            </RailTip>
          )}
          <RailTip show={collapsed} label="Log out">
            <button
              type="button"
              onClick={onRequestLogout}
              aria-label="Log out"
              className={cn(
                "flex h-9 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 text-[12.5px] font-medium text-[#fecdd3]/90 outline-none transition-colors hover:bg-rose-500/15 hover:text-[#ffe4e6] focus-visible:ring-2 focus-visible:ring-white/60",
                collapsed && "w-9 px-0",
              )}
            >
              <LogOut className="size-4" />
              {!collapsed && "Log out"}
            </button>
          </RailTip>
        </div>
      </div>
    </>
  );
}

function SchoolMark({ identity, spaceLabel }: { identity: WorkspaceIdentity; spaceLabel: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#fff] p-1 shadow-[0_6px_18px_-8px_rgba(0,0,0,0.6)]">
        <img src={identity.schoolLogo || bluethubLogo} alt="" className="size-full object-contain" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[13px] font-semibold leading-tight text-white">{identity.schoolName}</p>
        <p className="text-[10.5px] font-medium uppercase tracking-[0.14em] text-white/45">{spaceLabel}</p>
      </div>
    </div>
  );
}

// ── Desktop rail ─────────────────────────────────────────────────────────────
export function WorkspaceRail({ config, ...actions }: ShellActions & { config: WorkspaceRailConfig }) {
  const [collapsed, setCollapsed] = useState<boolean>(() => localData.retrieve<boolean>(config.collapseKey) ?? false);

  const setAndSave = (v: boolean) => {
    setCollapsed(v);
    localData.save(config.collapseKey, v);
  };

  return (
    <aside
      className={cn(
        "tc-rail relative hidden h-full shrink-0 flex-col transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:flex",
        collapsed ? "w-[76px]" : "w-[268px]",
      )}
    >
      <div className={cn("flex h-16 shrink-0 items-center gap-2 px-4", collapsed ? "justify-center px-2" : "justify-between")}>
        {!collapsed && <SchoolMark identity={config.identity} spaceLabel={config.spaceLabel} />}
        <RailTip show={collapsed} label="Expand sidebar">
          <button
            type="button"
            onClick={() => setAndSave(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="flex size-9 shrink-0 items-center justify-center rounded-xl text-white/60 outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60"
          >
            {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
          </button>
        </RailTip>
      </div>

      <NavBody {...actions} config={config} collapsed={collapsed} onExpand={() => setAndSave(false)} indicatorId={`${config.idPrefix}-rail`} />
    </aside>
  );
}

// ── Mobile sheet ─────────────────────────────────────────────────────────────
export function WorkspaceMobileNav({
  config,
  open,
  onOpenChange,
  onOpenPalette,
  onRequestLogout,
}: ShellActions & { config: WorkspaceRailConfig; open: boolean; onOpenChange: (open: boolean) => void }) {
  const close = () => onOpenChange(false);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" showCloseButton={false} className="tc-rail flex w-[288px] max-w-[85vw] flex-col gap-0 border-0 p-0 sm:max-w-[288px]">
        <SheetTitle className="sr-only">{config.navLabel} navigation</SheetTitle>
        <SheetDescription className="sr-only">Pages in your workspace</SheetDescription>
        <div className="flex h-16 shrink-0 items-center justify-between gap-1 px-4">
          <SchoolMark identity={config.identity} spaceLabel={config.spaceLabel} />
          <div className="flex shrink-0 items-center">
            <ThemeToggleButton className="flex size-9 items-center justify-center rounded-xl text-white/70 outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white/60" />
            <button
              type="button"
              onClick={close}
              aria-label="Close navigation"
              className="flex size-9 items-center justify-center rounded-xl text-white/70 hover:bg-white/10 hover:text-white"
            >
              <X className="size-[18px]" />
            </button>
          </div>
        </div>
        <NavBody
          config={config}
          collapsed={false}
          onNavigate={close}
          onOpenPalette={() => {
            close();
            onOpenPalette();
          }}
          onRequestLogout={() => {
            close();
            onRequestLogout();
          }}
          indicatorId={`${config.idPrefix}-sheet`}
        />
      </SheetContent>
    </Sheet>
  );
}
