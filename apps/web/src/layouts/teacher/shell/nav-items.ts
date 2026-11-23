import {
  BadgeCheck,
  BookOpenText,
  CalendarDays,
  CirclePlay,
  ClipboardCheck,
  FileClock,
  FileQuestion,
  LayoutDashboard,
  Library,
  ListChecks,
  Radio,
  School,
  Upload,
  UserCheck,
  type LucideIcon,
} from "lucide-react";

export interface TeacherNavChild {
  name: string;
  path: string;
  disabled?: boolean;
  /** Omitted = every teacher role. */
  roles?: string[];
}

export interface TeacherNavItem {
  name: string;
  icon: LucideIcon;
  path?: string;
  children?: TeacherNavChild[];
  disabled?: boolean;
  /** Extra words the ⌘K palette matches on. */
  keywords?: string[];
}

export interface TeacherNavGroup {
  label: string;
  items: TeacherNavItem[];
}

/**
 * Teacher navigation, grouped by workflow area so a teacher scans "what do I
 * need right now" — class-day actions, content authoring, then the assessment
 * pipeline (question sourcing → quiz → formal assessment) read top to bottom.
 */
export const TEACHER_NAV: TeacherNavGroup[] = [
  {
    label: "Overview",
    items: [
      { name: "Dashboard", icon: LayoutDashboard, path: "/teacher", keywords: ["home", "stats", "today"] },
      { name: "Calendar", icon: CalendarDays, path: "/calendar", keywords: ["term", "schedule", "events"] },
    ],
  },
  {
    label: "Classroom",
    items: [
      {
        name: "My Classroom",
        icon: School,
        keywords: ["students", "class", "performance"],
        children: [
          { name: "Overview", path: "/teacher/module" },
          { name: "Quiz", path: "/teacher/module/quiz" },
          { name: "Topic", path: "/teacher/module/quiz?view=topic", roles: ["ClassTeacher", "HeadTeacher"] },
          { name: "Per Student", path: "/teacher/module/quiz?view=student", roles: ["ClassTeacher", "HeadTeacher"] },
          { name: "Classroom Assessment", path: "/teacher/module/assessment" },
          { name: "Subject", path: "/teacher/module/subject" },
          { name: "Manage Subjects", path: "/teacher/module/classroom-subjects", roles: ["HeadTeacher"] },
          { name: "Attendance Records", path: "/teacher/module/attendance" },
        ],
      },
      { name: "Start Class", icon: CirclePlay, path: "/teacher/start-class", keywords: ["record", "whiteboard", "board", "teach"] },
      {
        name: "Live Class",
        icon: Radio,
        keywords: ["stream", "online", "meeting"],
        children: [
          { name: "Schedule a Live Class", path: "/teacher/live-class/new" },
          { name: "My Live Classes", path: "/teacher/live-class" },
        ],
      },
      { name: "Take Attendance", icon: UserCheck, path: "/teacher/attendance", keywords: ["register", "qr", "present", "absent"] },
    ],
  },
  {
    label: "Lessons",
    items: [
      { name: "Submit Lesson", icon: Upload, path: "/teacher/submit-lesson", keywords: ["upload", "new lesson", "publish"] },
      { name: "My Lessons", icon: Library, path: "/teacher/my-lessons", keywords: ["submitted", "approval", "lessons"] },
      { name: "My Drafts", icon: FileClock, path: "/teacher/drafts", keywords: ["draft", "unfinished", "saved"] },
      { name: "My Syllabus", icon: BookOpenText, path: "/teacher/syllabus", keywords: ["curriculum", "scheme", "plan"] },
    ],
  },
  {
    label: "Assessments",
    items: [
      {
        name: "Question Bank",
        icon: FileQuestion,
        keywords: ["questions", "scan", "ocr", "extract"],
        children: [
          { name: "Question Bank", path: "/teacher/question-bank", disabled: true },
          { name: "Browse Question Bank", path: "/teacher/assessment/view-questions" },
          { name: "Extract Question", path: "/teacher/assessment/upload-scan" },
          { name: "Create Question", path: "/teacher/assessment/createQuiz" },
          { name: "My Uploads", path: "/teacher/assessments/My-Uploads" },
          { name: "Browse by Topic", path: "/teacher/assessment/questionlist" },
        ],
      },
      {
        name: "Quiz",
        icon: ListChecks,
        keywords: ["quizzes", "test", "grading"],
        children: [
          { name: "Create Quiz", path: "/teacher/assessment/generate-quiz" },
          { name: "My Quizzes", path: "/teacher/quiz" },
          { name: "Grading", path: "/teacher/module/quiz-grading" },
        ],
      },
      {
        name: "Assessment",
        icon: ClipboardCheck,
        keywords: ["exam", "test", "grading", "assign"],
        children: [
          { name: "Create Assessment", path: "/teacher/assessment/config" },
          { name: "Manage Assessments", path: "/teacher/assessment/manage" },
          { name: "Assign to Students", path: "/teacher/assessment/assign-student" },
          { name: "Assessment Grading", path: "/teacher/assessment/pending-grading" },
          { name: "Exam Focus", path: "/teacher/assessment/exam-focus" },
        ],
      },
    ],
  },
  {
    label: "Other",
    items: [{ name: "Approvals", icon: BadgeCheck, path: "/teacher/approvals", keywords: ["review", "approve", "study group"] }],
  },
];

/** Children the current role may see (role-gated items are hidden, not disabled). */
export function visibleChildren(item: TeacherNavItem, roleName?: string): TeacherNavChild[] {
  return (item.children ?? []).filter((c) => !c.roles?.length || (!!roleName && c.roles.includes(roleName)));
}

/**
 * Sibling children can share a pathname and differ only by query string
 * ("/teacher/module/quiz" vs "?view=topic"), which NavLink's isActive ignores —
 * so match search params too.
 */
export function isChildPathActive(childPath: string, pathname: string, search: string): boolean {
  const [childPathname, childQuery = ""] = childPath.split("?");
  if (pathname !== childPathname) return false;
  if (!childQuery) return !new URLSearchParams(search).has("view");
  const current = new URLSearchParams(search);
  for (const [key, value] of new URLSearchParams(childQuery)) {
    if (current.get(key) !== value) return false;
  }
  return true;
}

/** Routes that live under /teacher but aren't nav entries, for the top bar title. */
const EXTRA_ROUTES: { test: RegExp; group: string; title: string }[] = [
  { test: /^\/teacher\/assessment\/?$/, group: "Assessments", title: "Assessment Tools" },
  { test: /^\/teacher\/assessment\/review/, group: "Question Bank", title: "Review Questions" },
  { test: /^\/teacher\/assessment\/questionlist\/subtopic/, group: "Question Bank", title: "Subtopic Questions" },
  { test: /^\/teacher\/quiz\/.+/, group: "Quiz", title: "Quiz Detail" },
  { test: /^\/teacher\/(syllabus\/create|create-syllabus)/, group: "Lessons", title: "Create Syllabus" },
  { test: /^\/teacher\/live-class\/.+\/end/, group: "Live Class", title: "Class Summary" },
  { test: /^\/teacher\/recorded-class/, group: "Classroom", title: "Recorded Class" },
  { test: /^\/teacher\/pending-uploads/, group: "Lessons", title: "Pending Uploads" },
  { test: /^\/teacher\/approvals\/recording/, group: "Approvals", title: "Recording Review" },
  { test: /^\/teacher\/analytics/, group: "Overview", title: "Analytics" },
  { test: /^\/teacher\/(resume-class|class-info)/, group: "Classroom", title: "Resume Class" },
];

/** Where am I? → `{ group, title }` for the top bar. */
export function matchTeacherNav(pathname: string, search = ""): { group: string; title: string } {
  for (const group of TEACHER_NAV) {
    for (const item of group.items) {
      if (item.path && (pathname === item.path || (item.path !== "/teacher" && pathname.startsWith(`${item.path}/`)))) {
        return { group: group.label, title: item.name };
      }
      const child = item.children?.find((c) => isChildPathActive(c.path, pathname, search));
      if (child) return { group: item.name, title: child.name };
    }
  }
  const extra = EXTRA_ROUTES.find((r) => r.test.test(pathname));
  if (extra) return { group: extra.group, title: extra.title };
  return { group: "Teacher", title: "Workspace" };
}

/** Nav item that owns the current route (used to auto-expand its group). */
export function activeItemName(pathname: string): string | null {
  for (const group of TEACHER_NAV) {
    for (const item of group.items) {
      if (item.children?.some((c) => c.path.split("?")[0] === pathname)) return item.name;
    }
  }
  return null;
}

export const ROLE_LABELS: Record<string, string> = {
  SubjectTeacher: "Subject Teacher",
  ClassTeacher: "Class Teacher",
  HeadTeacher: "Head Teacher",
};
