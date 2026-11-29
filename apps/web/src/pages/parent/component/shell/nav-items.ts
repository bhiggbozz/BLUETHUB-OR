import { CalendarCheck2, CalendarDays, FileText, LayoutGrid, ListChecks, Sparkles, type LucideIcon } from "lucide-react";

export interface ParentNavItem {
  name: string;
  short: string;
  path: string;
  icon: LucideIcon;
  description: string;
  /** Second key of the "g then x" shortcut. */
  hotkey: string;
  end?: boolean;
}

export const PARENT_NAV: ParentNavItem[] = [
  {
    name: "Overview",
    short: "Overview",
    path: "/parent",
    icon: LayoutGrid,
    description: "This month at a glance, with suggested next steps",
    hotkey: "o",
    end: true,
  },
  {
    name: "Attendance",
    short: "Attendance",
    path: "/parent/attendance",
    icon: CalendarCheck2,
    description: "Rates, a 12-week calendar and every recorded session",
    hotkey: "a",
  },
  {
    name: "Practice assessment",
    short: "Practice",
    path: "/parent/assessment",
    icon: Sparkles,
    description: "Build a quick quiz from topics your child was taught",
    hotkey: "p",
  },
  {
    name: "Practice quizzes",
    short: "Quizzes",
    path: "/parent/practice-quiz",
    icon: ListChecks,
    description: "Send a short practice quiz straight to your child's account",
    hotkey: "q",
  },
  {
    name: "Report cards",
    short: "Reports",
    path: "/parent/report-cards",
    icon: FileText,
    description: "Each child's published term report cards",
    hotkey: "r",
  },
  {
    name: "Calendar",
    short: "Calendar",
    path: "/calendar",
    icon: CalendarDays,
    description: "School sessions, terms and important dates",
    hotkey: "c",
  },
];

export const isNavActive = (item: ParentNavItem, pathname: string) =>
  item.end ? pathname === item.path || pathname === `${item.path}/` : pathname.startsWith(item.path);
