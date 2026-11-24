import type { LucideIcon } from "lucide-react";

/*
 * Navigation model shared by the staff workspaces (teacher + admin). Each
 * portal declares its own nav data; the rail, top-bar title and ⌘K palette
 * all read it through these helpers.
 */

export interface WorkspaceNavChild {
  name: string;
  path: string;
  disabled?: boolean;
  /** Omitted = every role the portal's route guard allows. */
  roles?: string[];
}

export interface WorkspaceNavItem {
  name: string;
  icon: LucideIcon;
  path?: string;
  children?: WorkspaceNavChild[];
  disabled?: boolean;
  /** Omitted = every role. Items the role can't use are hidden, not disabled. */
  roles?: string[];
  /** Extra words the ⌘K palette matches on. */
  keywords?: string[];
}

export interface WorkspaceNavGroup {
  label: string;
  items: WorkspaceNavItem[];
}

export interface ExtraRoute {
  test: RegExp;
  group: string;
  title: string;
}

const allowed = (roles: string[] | undefined, roleName?: string) => !roles?.length || (!!roleName && roles.includes(roleName));

/** Top-level items the role may see. */
export function visibleItems(items: WorkspaceNavItem[], roleName?: string): WorkspaceNavItem[] {
  return items.filter((i) => allowed(i.roles, roleName));
}

/** Children the role may see (role-gated items are hidden, not disabled). */
export function visibleChildren(item: WorkspaceNavItem, roleName?: string): WorkspaceNavChild[] {
  return (item.children ?? []).filter((c) => allowed(c.roles, roleName));
}

/** Groups with role filtering applied; groups left empty are dropped. */
export function visibleNav(nav: WorkspaceNavGroup[], roleName?: string): WorkspaceNavGroup[] {
  return nav
    .map((g) => ({ ...g, items: visibleItems(g.items, roleName) }))
    .filter((g) => g.items.length > 0);
}

/**
 * Sibling children can share a pathname and differ only by query string
 * ("/teacher/module/quiz" vs "?view=topic"), which NavLink's isActive ignores —
 * so match search params too. Comparison is case-insensitive on the path
 * because some admin routes are linked with mixed case (".../Teacher").
 */
export function isChildPathActive(childPath: string, pathname: string, search: string): boolean {
  const [childPathname, childQuery = ""] = childPath.split("?");
  if (pathname.toLowerCase() !== childPathname.toLowerCase()) return false;
  if (!childQuery) return !new URLSearchParams(search).has("view");
  const current = new URLSearchParams(search);
  for (const [key, value] of new URLSearchParams(childQuery)) {
    if (current.get(key) !== value) return false;
  }
  return true;
}

/** Where am I? → `{ group, title }` for the top bar. */
export function matchNav(
  nav: WorkspaceNavGroup[],
  pathname: string,
  search: string,
  options: { homePath: string; extras?: ExtraRoute[]; fallback: { group: string; title: string } },
): { group: string; title: string } {
  const path = pathname.toLowerCase();
  for (const group of nav) {
    for (const item of group.items) {
      const itemPath = item.path?.toLowerCase();
      if (itemPath && (path === itemPath || (item.path !== options.homePath && path.startsWith(`${itemPath}/`)))) {
        return { group: group.label, title: item.name };
      }
      const child = item.children?.find((c) => isChildPathActive(c.path, pathname, search));
      if (child) return { group: item.name, title: child.name };
    }
  }
  const extra = options.extras?.find((r) => r.test.test(pathname));
  if (extra) return { group: extra.group, title: extra.title };
  return options.fallback;
}

/** Nav item that owns the current route (used to auto-expand its group). */
export function activeItemName(nav: WorkspaceNavGroup[], pathname: string): string | null {
  const path = pathname.toLowerCase();
  for (const group of nav) {
    for (const item of group.items) {
      if (item.children?.some((c) => c.path.split("?")[0].toLowerCase() === path)) return item.name;
    }
  }
  return null;
}
