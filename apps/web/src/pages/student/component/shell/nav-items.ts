import {
  BarChart3,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  Crown,
  FileText,
  HeartHandshake,
  LayoutDashboard,
  ListChecks,
  MessagesSquare,
  MonitorPlay,
  Radio,
  School,
  Settings,
  UserRound,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export interface StudentNavChild {
  name: string;
  path: string;
  /** Needs a live backend connection: still visible offline, but gated with a toast. */
  requiresOnline?: boolean;
}

export interface StudentNavItem {
  name: string;
  icon: LucideIcon;
  path?: string;
  children?: StudentNavChild[];
  /** Visible but not yet available — rendered with a "Soon" tag, never navigates. */
  comingSoon?: boolean;
  requiresOnline?: boolean;
  /** Extra search terms for the command palette. */
  keywords?: string[];
}

export interface StudentNavGroup {
  label: string;
  items: StudentNavItem[];
}

export const STUDENT_NAV: StudentNavGroup[] = [
  {
    label: "Overview",
    items: [
      { name: "Dashboard", path: "/student", icon: LayoutDashboard, keywords: ["home", "overview"] },
      { name: "Calendar", path: "/calendar", icon: CalendarDays, requiresOnline: true, keywords: ["term", "schedule", "events"] },
    ],
  },
  {
    label: "Learning",
    items: [
      {
        name: "Assessments",
        icon: ClipboardCheck,
        keywords: ["exam", "test", "scores", "results"],
        children: [
          { name: "My Assessments", path: "/student/assessment", requiresOnline: true },
          { name: "Assessment Scores", path: "/student/assessment/assessment-score", requiresOnline: true },
          { name: "Subject Scores", path: "/student/assessment/subject-scores", requiresOnline: true },
          { name: "Subtopic Scores", path: "/student/assessment/subtopic-scores", requiresOnline: true },
        ],
      },
      { name: "My Classroom", path: "/student/module", icon: School, requiresOnline: true, keywords: ["class", "classmates", "overview", "performance"] },
      { name: "My Report Cards", path: "/student/report-cards", icon: FileText, requiresOnline: true, keywords: ["grades", "report card", "term results"] },
      { name: "My Courses", path: "/student/my-course", icon: BookOpen, requiresOnline: true, keywords: ["subjects", "topics"] },
      { name: "Quizzes", path: "/student/Quizzes", icon: ListChecks, requiresOnline: true, keywords: ["practice", "questions"] },
      { name: "From Your Parent", path: "/student/parent-quiz", icon: HeartHandshake, requiresOnline: true, keywords: ["parent", "practice quiz"] },
    ],
  },
  {
    label: "Classes",
    items: [
      // Not gated: previously-opened lessons are cached (Cache API + IndexedDB)
      // and must stay watchable with no network at all.
      { name: "Recorded Classes", path: "/student/recorded-class", icon: MonitorPlay, keywords: ["lessons", "videos", "replay", "watch"] },
      { name: "Live Class", path: "/student/live-class", icon: Radio, keywords: ["join", "stream"] },
    ],
  },
  {
    label: "Community",
    items: [
      // Forum screens still run on sample data; see pages/student/Discussion forum/index.tsx.
      { name: "Discussion Forum", icon: MessagesSquare, comingSoon: true },
      { name: "Study Groups", path: "/student/study-groups", icon: UsersRound, requiresOnline: true, keywords: ["groups", "peers"] },
      { name: "Premium", icon: Crown, comingSoon: true },
    ],
  },
];

/** Account destinations: profile menu + command palette (not in the rail). */
export const STUDENT_ACCOUNT_LINKS: (StudentNavItem & { path: string })[] = [
  { name: "My Profile", path: "/student/profile", icon: UserRound, keywords: ["account", "qr", "id card"] },
  { name: "Grades & Progress", path: "/student/Grades-Progress", icon: BarChart3, requiresOnline: true, keywords: ["performance", "grades"] },
  { name: "Settings", path: "/student/Settings", icon: Settings, keywords: ["preferences", "password"] },
];

export interface NavMatch {
  group: string;
  title: string;
  icon: LucideIcon;
}

const norm = (p: string) => p.toLowerCase().replace(/\/+$/, "") || "/";

/**
 * Longest-prefix match of the current path against every nav destination,
 * so deep links (e.g. /student/assessment/123/attempt/9) still resolve to
 * the section they belong to. Route matching is case-insensitive, so is this.
 */
export function matchStudentNav(pathname: string): NavMatch {
  const path = norm(pathname);
  let best: (NavMatch & { len: number }) | null = null;

  const consider = (target: string, match: NavMatch) => {
    const t = norm(target);
    const hit = t === "/student" ? path === t : path === t || path.startsWith(`${t}/`);
    if (hit && (!best || t.length > best.len)) best = { ...match, len: t.length };
  };

  for (const group of STUDENT_NAV) {
    for (const item of group.items) {
      if (item.path) consider(item.path, { group: group.label, title: item.name, icon: item.icon });
      item.children?.forEach((c) => consider(c.path, { group: item.name, title: c.name, icon: item.icon }));
    }
  }
  STUDENT_ACCOUNT_LINKS.forEach((l) => consider(l.path, { group: "Account", title: l.name, icon: l.icon }));

  const found = best as (NavMatch & { len: number }) | null;
  return found ?? { group: "Student", title: "Bluethub", icon: LayoutDashboard };
}
