import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { BadgeCheck, LogOut, Moon, Palette, Settings, Sun } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@bluethub/ui-kit";
import { useThemeControls } from "@/component/shared/theme-toggle";
import { visibleChildren, visibleNav } from "@/component/shell/workspace-nav";
import { ADMIN_CREATE_ACTIONS, useAdminIdentity } from "./admin-shell-config";
import { ADMIN_NAV } from "./nav-items";
import { usePendingApprovals } from "./pending-approvals";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestLogout: () => void;
}

/** ⌘K / Ctrl+K: jump to any admin page or start a common task. */
export function AdminCommandPalette({ open, onOpenChange, onRequestLogout }: CommandPaletteProps) {
  const navigate = useNavigate();
  const me = useAdminIdentity();
  const { pending } = usePendingApprovals();
  const theme = useThemeControls();
  const nav = useMemo(() => visibleNav(ADMIN_NAV, me.roleName), [me.roleName]);
  const themeLabel = theme.resolved === "dark" ? "Switch to light mode" : "Switch to dark mode";

  const go = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title="Go to…" description="Search admin pages and actions" className="rounded-2xl sm:max-w-lg">
      <CommandInput placeholder="Search pages or actions…" />
      <CommandList className="max-h-[60vh]">
        <CommandEmpty>Nothing matches that search.</CommandEmpty>

        {pending > 0 && (
          <CommandGroup heading="Needs attention">
            <CommandItem value="Pending approvals" keywords={["review", "approve", "requests"]} onSelect={() => go("/admin/approvals")}>
              <BadgeCheck className="text-amber-600" />
              <span>Pending approvals</span>
              <span className="ml-auto text-xs text-muted-foreground">{pending}</span>
            </CommandItem>
          </CommandGroup>
        )}

        <CommandGroup heading="Create">
          {ADMIN_CREATE_ACTIONS.map((a) => (
            <CommandItem key={a.path} value={a.label} keywords={a.keywords} onSelect={() => go(a.path)}>
              <a.icon className="text-[var(--tc-brand)]" />
              <span>{a.label}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        {nav.map((group) => (
          <CommandGroup key={group.label} heading={group.label}>
            {group.items.flatMap((item) => {
              const Icon = item.icon;
              if (item.disabled) return [];
              if (item.children) {
                return visibleChildren(item, me.roleName)
                  .filter((c) => !c.disabled)
                  .map((child) => (
                    <CommandItem key={child.path} value={`${item.name} ${child.name}`} keywords={item.keywords} onSelect={() => go(child.path)}>
                      <Icon className="text-[var(--tc-brand)]" />
                      <span>
                        <span className="text-muted-foreground">{item.name} / </span>
                        {child.name}
                      </span>
                    </CommandItem>
                  ));
              }
              return [
                <CommandItem key={item.path} value={item.name} keywords={item.keywords} onSelect={() => go(item.path!)}>
                  <Icon className="text-[var(--tc-brand)]" />
                  <span>{item.name}</span>
                </CommandItem>,
              ];
            })}
          </CommandGroup>
        ))}

        <CommandSeparator />
        <CommandGroup heading="Account">
          {me.isSuper && (
            <>
              <CommandItem value="Settings" keywords={["features", "flags", "configuration"]} onSelect={() => go("/admin/settings")}>
                <Settings className="text-[var(--tc-brand)]" />
                <span>Settings</span>
              </CommandItem>
              <CommandItem value="School branding" keywords={["logo"]} onSelect={() => go("/admin/school-branding")}>
                <Palette className="text-[var(--tc-brand)]" />
                <span>School branding</span>
              </CommandItem>
            </>
          )}
          <CommandItem
            value={themeLabel}
            keywords={["theme", "dark", "light", "appearance", "night"]}
            onSelect={() => {
              theme.toggle();
              onOpenChange(false);
            }}
          >
            {theme.resolved === "dark" ? <Sun className="text-[var(--tc-brand)]" /> : <Moon className="text-[var(--tc-brand)]" />}
            <span>{themeLabel}</span>
          </CommandItem>
          <CommandItem
            value="Log out"
            keywords={["sign out", "exit"]}
            onSelect={() => {
              onOpenChange(false);
              onRequestLogout();
            }}
          >
            <LogOut className="text-rose-600" />
            <span>Log out</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
