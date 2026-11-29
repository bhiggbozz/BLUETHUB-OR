import { useNavigate } from "react-router-dom";
import { ClipboardPlus, CloudUpload, FilePlus2, ListPlus, LogOut, Moon, Radio, Sun, Upload, UserCheck, type LucideIcon } from "lucide-react";
import { useThemeControls } from "@/component/shared/theme-toggle";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@bluethub/ui-kit";
import { TEACHER_NAV, visibleChildren } from "./nav-items";
import { usePendingUploads } from "./pending-uploads";
import { useTeacherIdentity } from "./use-teacher-identity";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestLogout: () => void;
}

interface QuickAction {
  label: string;
  path: string;
  icon: LucideIcon;
  keywords: string[];
}

/** Things teachers start from scratch — also offered in the top bar "Create" menu. */
export const TEACHER_CREATE_ACTIONS: QuickAction[] = [
  { label: "Submit a lesson", path: "/teacher/submit-lesson", icon: Upload, keywords: ["new lesson", "upload", "publish"] },
  { label: "Create a question", path: "/teacher/assessment/createQuiz", icon: FilePlus2, keywords: ["question bank", "type question"] },
  { label: "Create a quiz", path: "/teacher/assessment/generate-quiz", icon: ListPlus, keywords: ["generate quiz", "test"] },
  { label: "Create an assessment", path: "/teacher/assessment/config", icon: ClipboardPlus, keywords: ["exam", "test"] },
  { label: "Schedule a live class", path: "/teacher/live-class/new", icon: Radio, keywords: ["stream", "online class"] },
  { label: "Take attendance", path: "/teacher/attendance", icon: UserCheck, keywords: ["register", "qr"] },
];

/** ⌘K / Ctrl+K: jump to any teacher page or start a common task. */
export function TeacherCommandPalette({ open, onOpenChange, onRequestLogout }: CommandPaletteProps) {
  const navigate = useNavigate();
  const me = useTeacherIdentity();
  const { stats } = usePendingUploads();
  const theme = useThemeControls();
  const themeLabel = theme.resolved === "dark" ? "Switch to light mode" : "Switch to dark mode";

  const go = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Go to…"
      description="Search teacher pages and actions"
      className="rounded-2xl sm:max-w-lg"
    >
      <CommandInput placeholder="Search pages or actions…" />
      <CommandList className="max-h-[60vh]">
        <CommandEmpty>Nothing matches that search.</CommandEmpty>

        {stats.sessions > 0 && (
          <CommandGroup heading="Needs attention">
            <CommandItem value="Pending uploads" keywords={["sync", "recording", "offline"]} onSelect={() => go("/teacher/pending-uploads")}>
              <CloudUpload className="text-amber-600" />
              <span>Pending uploads</span>
              <span className="ml-auto text-xs text-muted-foreground">
                {stats.sessions} session{stats.sessions === 1 ? "" : "s"}
              </span>
            </CommandItem>
          </CommandGroup>
        )}

        <CommandGroup heading="Create">
          {TEACHER_CREATE_ACTIONS.map((a) => (
            <CommandItem key={a.path} value={a.label} keywords={a.keywords} onSelect={() => go(a.path)}>
              <a.icon className="text-[var(--tc-brand)]" />
              <span>{a.label}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        {TEACHER_NAV.map((group) => (
          <CommandGroup key={group.label} heading={group.label}>
            {group.items.flatMap((item) => {
              const Icon = item.icon;
              if (item.disabled) return [];
              if (item.children) {
                return visibleChildren(item, me.roleName)
                  .filter((c) => !c.disabled)
                  .map((child) => (
                    <CommandItem
                      key={child.path}
                      value={`${item.name} ${child.name}`}
                      keywords={item.keywords}
                      onSelect={() => go(child.path)}
                    >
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
