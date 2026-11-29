import {
  BadgeCheck,
  BarChart3,
  BookCheck,
  Boxes,
  CalendarDays,
  CheckCheck,
  ClipboardCheck,
  ClipboardList,
  FileQuestion,
  IdCard,
  LayoutDashboard,
  ListChecks,
  Palette,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  UsersRound,
} from "lucide-react";
import {
  matchNav,
  type ExtraRoute,
  type WorkspaceNavGroup,
} from "@/component/shell/workspace-nav";

const SUPER = ["SuperAdministrator"];

/**
 * Admin console navigation, grouped by job: oversight first, then people,
 * content review, and the assessment pipeline. `roles` hides items a plain
 * Administrator can't use (the route guards still enforce access).
 */
export const ADMIN_NAV: WorkspaceNavGroup[] = [
  {
    label: "Overview",
    items: [
      { name: "Dashboard", icon: LayoutDashboard, path: "/admin", keywords: ["home", "stats", "school"] },
      { name: "Analytics", icon: BarChart3, path: "/admin/analytics", keywords: ["performance", "scores", "reports"] },
      { name: "Attendance", icon: UserCheck, path: "/admin/attendance-analytics", keywords: ["present", "absent", "register"] },
      { name: "Calendar", icon: CalendarDays, path: "/admin/calendar", keywords: ["term", "session", "holiday", "events"] },
    ],
  },
  {
    label: "People",
    items: [
      {
        name: "Users",
        icon: Users,
        keywords: ["register", "students", "teachers", "classes", "subjects", "enrol"],
        children: [
          { name: "Student", path: "/admin/registration/student" },
          { name: "Unlock User", path: "/admin/registration/student/unlock-user" },
          { name: "Teacher", path: "/admin/registration/teacher" },
          { name: "Subject", path: "/admin/registration/courses" },
          { name: "Class", path: "/admin/registration/class" },
        ],
      },
      {
        name: "Parents",
        icon: UsersRound,
        keywords: ["guardian", "family", "link student"],
        children: [
          { name: "Create / Manage Parent", path: "/admin/registration/parent" },
          { name: "Attach Student", path: "/admin/registration/parent/attach" },
          { name: "Search Parents", path: "/admin/registration/parent/search" },
          { name: "Enable Parent", path: "/admin/registration/parent/enable", disabled: true },
        ],
      },
      { name: "Admin Permissions", icon: ShieldCheck, path: "/admin/admin-permissions", roles: SUPER, keywords: ["roles", "access", "rights"] },
    ],
  },
  {
    label: "Content",
    items: [
      { name: "Lesson Approval", icon: BookCheck, path: "/admin/lesson-approval", keywords: ["review lessons", "publish"] },
      { name: "Approvals", icon: BadgeCheck, path: "/admin/approvals", keywords: ["study group", "requests", "pending"] },
      { name: "Module", icon: Boxes, path: "/admin/module", keywords: ["curriculum", "topics"] },
      { name: "School Branding", icon: Palette, path: "/admin/school-branding", roles: SUPER, keywords: ["logo", "colours", "school name"] },
    ],
  },
  {
    label: "Performance",
    items: [
      {
        name: "Question Bank",
        icon: FileQuestion,
        keywords: ["questions", "scan", "extract", "ocr"],
        children: [
          { name: "Browse Question Bank", path: "/admin/assessment/question-bank" },
          { name: "Create Question", path: "/admin/assessment/create-question" },
          { name: "Extract Question", path: "/admin/assessment/upload-scan" },
          { name: "My Uploads", path: "/admin/assessment/my-uploads" },
        ],
      },
      {
        name: "Quiz",
        icon: ListChecks,
        keywords: ["quizzes", "results"],
        children: [
          { name: "Create Quiz", path: "/admin/assessment/generate-quiz" },
          { name: "My Quizzes", path: "/admin/quiz" },
          { name: "By Class", path: "/admin/quiz/class" },
          { name: "By Subject", path: "/admin/quiz/subject" },
          { name: "By Student", path: "/admin/quiz/student" },
        ],
      },
      {
        name: "Assessment",
        icon: ClipboardCheck,
        keywords: ["exam", "test", "grading"],
        children: [
          { name: "Create Assessment", path: "/admin/assessment/config" },
          { name: "Manage Assessments", path: "/admin/assessment/manage" },
          { name: "Assign to Students", path: "/admin/assessment/assign-student" },
          { name: "Assessment Grading", path: "/admin/assessment/pending-grading" },
          { name: "Exam Focus", path: "/admin/assessment/exam-focus" },
          { name: "By Class", path: "/admin/assessment/class" },
          { name: "By Subject", path: "/admin/assessment/subject" },
          { name: "By Student", path: "/admin/assessment/student" },
        ],
      },
    ],
  },
  {
    label: "Reports",
    items: [
      { name: "Report Card Settings", icon: Settings, path: "/admin/reports/settings", keywords: ["report card", "template", "grading", "grade bands"] },
      { name: "Subject Scores", icon: ClipboardList, path: "/admin/reports/subject-scores", keywords: ["report card", "grades", "ca", "exam"] },
      { name: "Class Cards", icon: IdCard, path: "/admin/reports/class-cards", keywords: ["report card", "remarks", "behaviour"] },
      { name: "Report Approvals", icon: CheckCheck, path: "/admin/reports/approvals", keywords: ["report card", "publish", "review"] },
    ],
  },
];

/** Routes under /admin that aren't nav entries, for the top bar title. */
const EXTRA_ROUTES: ExtraRoute[] = [
  { test: /^\/admin\/registration\/student\/(new|enrollment)/i, group: "Users", title: "Register Student" },
  { test: /^\/admin\/registration\/student\/all/i, group: "Users", title: "All Students" },
  { test: /^\/admin\/registration\/student\/(.+\/)?edit/i, group: "Users", title: "Edit Student" },
  { test: /^\/admin\/registration\/courses\/new/i, group: "Users", title: "New Subject" },
  { test: /^\/admin\/registration\/courses\/view-all-subject/i, group: "Users", title: "All Subjects" },
  { test: /^\/admin\/registration\/class\/new/i, group: "Users", title: "New Class" },
  { test: /^\/admin\/registration\/class\/view-all/i, group: "Users", title: "All Classes" },
  { test: /^\/admin\/registration\/teacher\/assign-role/i, group: "Users", title: "Assign Role" },
  { test: /^\/admin\/registration\/teacher\/email-verification/i, group: "Users", title: "Email Verification" },
  { test: /^\/admin\/registration\/teacher\/[^/]+\/edit/i, group: "Users", title: "Edit Teacher" },
  { test: /^\/admin\/registration\/teacher\/admin$/i, group: "Users", title: "Admin Role" },
  { test: /^\/admin\/registration\/teacher\/.+/i, group: "Users", title: "Teacher Roles" },
  { test: /^\/admin\/calendar\/setup/i, group: "Calendar", title: "Term Setup" },
  { test: /^\/admin\/quiz\/.+/i, group: "Quiz", title: "Quiz Detail" },
  { test: /^\/admin\/approvals\/recording/i, group: "Approvals", title: "Recording Review" },
  { test: /^\/admin\/settings/i, group: "Account", title: "Settings" },
];

export function matchAdminNav(pathname: string, search = ""): { group: string; title: string } {
  return matchNav(ADMIN_NAV, pathname, search, {
    homePath: "/admin",
    extras: EXTRA_ROUTES,
    fallback: { group: "Admin", title: "Console" },
  });
}

export const ADMIN_ROLE_LABELS: Record<string, string> = {
  SuperAdministrator: "Super Administrator",
  Administrator: "Administrator",
  Admin: "Administrator",
};
