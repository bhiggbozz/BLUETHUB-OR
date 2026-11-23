import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { LogOut, Moon, Sun, WifiOff } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@bluethub/ui-kit";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { STUDENT_ACCOUNT_LINKS, STUDENT_NAV } from "./nav-items";
import { useStudentTheme } from "@/component/shared/theme-toggle";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestLogout: () => void;
}

export { PALETTE_SHORTCUT } from "@/hooks/useCommandPaletteHotkey";

/** ⌘K / Ctrl+K: jump to any student page by name or keyword. */
export function StudentCommandPalette({ open, onOpenChange, onRequestLogout }: CommandPaletteProps) {
  const navigate = useNavigate();
  const isOnline = useOnlineStatus();
  const theme = useStudentTheme();

  const go = (path: string, requiresOnline?: boolean) => {
    if (requiresOnline && !isOnline) {
      toast.error("This needs an internet connection");
      return;
    }
    onOpenChange(false);
    navigate(path);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Go to…"
      description="Search student pages"
      className="rounded-2xl sm:max-w-lg"
    >
      <CommandInput placeholder="Where do you want to go?" />
      <CommandList className="max-h-[60vh]">
        <CommandEmpty>No page matches that search.</CommandEmpty>
        {STUDENT_NAV.map((group) => (
          <CommandGroup key={group.label} heading={group.label}>
            {group.items.flatMap((item) => {
              const Icon = item.icon;
              if (item.comingSoon) return [];
              if (item.children) {
                return item.children.map((child) => (
                  <CommandItem
                    key={child.path}
                    value={`${item.name} ${child.name}`}
                    keywords={item.keywords}
                    onSelect={() => go(child.path, child.requiresOnline)}
                  >
                    <Icon className="text-[var(--st-brand-fg)]" />
                    <span>
                      <span className="text-muted-foreground">{item.name} / </span>
                      {child.name}
                    </span>
                    {child.requiresOnline && !isOnline && <WifiOff className="ml-auto opacity-60" />}
                  </CommandItem>
                ));
              }
              return [
                <CommandItem
                  key={item.path}
                  value={item.name}
                  keywords={item.keywords}
                  onSelect={() => go(item.path!, item.requiresOnline)}
                >
                  <Icon className="text-[var(--st-brand-fg)]" />
                  <span>{item.name}</span>
                  {item.requiresOnline && !isOnline && <WifiOff className="ml-auto opacity-60" />}
                </CommandItem>,
              ];
            })}
          </CommandGroup>
        ))}
        <CommandSeparator />
        <CommandGroup heading="Account">
          {STUDENT_ACCOUNT_LINKS.map((link) => {
            const Icon = link.icon;
            return (
              <CommandItem
                key={link.path}
                value={link.name}
                keywords={link.keywords}
                onSelect={() => go(link.path, link.requiresOnline)}
              >
                <Icon className="text-[var(--st-brand-fg)]" />
                <span>{link.name}</span>
              </CommandItem>
            );
          })}
          <CommandItem
            value={theme.resolved === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            keywords={["theme", "dark", "light", "appearance", "night"]}
            onSelect={() => {
              theme.toggle();
              onOpenChange(false);
            }}
          >
            {theme.resolved === "dark" ? <Sun className="text-[var(--st-brand-fg)]" /> : <Moon className="text-[var(--st-brand-fg)]" />}
            <span>{theme.resolved === "dark" ? "Switch to light mode" : "Switch to dark mode"}</span>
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

export { useCommandPaletteHotkey } from "@/hooks/useCommandPaletteHotkey";
