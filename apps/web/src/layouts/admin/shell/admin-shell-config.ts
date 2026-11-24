import { useMemo } from "react";
import {
  ClipboardPlus,
  FilePlus2,
  GraduationCap,
  ListPlus,
  School,
  UserPlus,
  UsersRound,
  BookPlus,
  type LucideIcon,
} from "lucide-react";
import { useAuthContext } from "@/contexts/auth-context";
import type { SchoolInfo } from "@/services";
import { localData } from "@/utils";
import type { WorkspaceRailConfig } from "@/component/shell/workspace-rail";
import { ADMIN_NAV, ADMIN_ROLE_LABELS } from "./nav-items";

export interface AdminQuickAction {
  label: string;
  path: string;
  icon: LucideIcon;
  keywords: string[];
}

/** Things admins start from scratch — the top bar "Create" menu and ⌘K. */
export const ADMIN_CREATE_ACTIONS: AdminQuickAction[] = [
  { label: "Register a student", path: "/admin/registration/student/enrollment", icon: UserPlus, keywords: ["enrol", "new student", "admission"] },
  { label: "Add a teacher", path: "/admin/registration/teacher", icon: GraduationCap, keywords: ["staff", "new teacher", "head teacher"] },
  { label: "Create a parent", path: "/admin/registration/parent", icon: UsersRound, keywords: ["guardian", "family"] },
  { label: "Create a class", path: "/admin/registration/class/new", icon: School, keywords: ["classroom", "arm", "form"] },
  { label: "Create a subject", path: "/admin/registration/courses/new", icon: BookPlus, keywords: ["course", "curriculum"] },
  { label: "Create a question", path: "/admin/assessment/create-question", icon: FilePlus2, keywords: ["question bank"] },
  { label: "Create a quiz", path: "/admin/assessment/generate-quiz", icon: ListPlus, keywords: ["test"] },
  { label: "Create an assessment", path: "/admin/assessment/config", icon: ClipboardPlus, keywords: ["exam", "test"] },
];

export interface AdminIdentity {
  firstName: string;
  fullName: string;
  initials: string;
  roleName?: string;
  roleLabel: string;
  isSuper: boolean;
  schoolName: string;
  schoolLogo?: string;
}

export function useAdminIdentity(): AdminIdentity {
  const { user } = useAuthContext();
  return useMemo(() => {
    const school = localData.retrieve<SchoolInfo>("schoolInfo");
    const fullName = `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() || "Administrator";
    const initials =
      fullName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join("") || "A";
    return {
      firstName: user?.firstName?.trim() || "Admin",
      fullName,
      initials,
      roleName: user?.roleName,
      roleLabel: (user?.roleName && ADMIN_ROLE_LABELS[user.roleName]) || user?.roleName || "Administrator",
      isSuper: user?.roleName === "SuperAdministrator",
      schoolName: school?.schoolName || "Bluethub",
      schoolLogo: school?.logoUrl || undefined,
    };
  }, [user]);
}

/** Admin configuration of the shared workspace rail. */
export function useAdminRailConfig(): WorkspaceRailConfig {
  const me = useAdminIdentity();
  return useMemo(
    () => ({
      nav: ADMIN_NAV,
      identity: {
        fullName: me.fullName,
        initials: me.initials,
        roleName: me.roleName,
        roleLabel: me.roleLabel,
        chips: [],
        emptyChipsLabel: me.isSuper ? "All permissions" : "Permissions set by your super admin",
        schoolName: me.schoolName,
        schoolLogo: me.schoolLogo,
      },
      homePath: "/admin",
      spaceLabel: "Admin console",
      navLabel: "Admin",
      collapseKey: "navVNextT",
      idPrefix: "ad",
      // Settings is SuperAdministrator-only (as before); others don't see it.
      settings: me.isSuper ? { path: "/admin/settings" } : null,
    }),
    [me],
  );
}
