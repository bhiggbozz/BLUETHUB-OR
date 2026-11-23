import { useMemo } from "react";
import { isTeacherRoleData, useAuthContext } from "@/contexts/auth-context";
import type { SchoolInfo } from "@/services";
import { localData } from "@/utils";
import { ROLE_LABELS } from "./nav-items";

export interface TeacherIdentity {
  firstName: string;
  fullName: string;
  initials: string;
  roleName?: string;
  roleLabel: string;
  classNames: string[];
  subjectNames: string[];
  schoolName: string;
  schoolLogo?: string;
}

/** Everything the shell shows about the signed-in teacher, derived once. */
export function useTeacherIdentity(): TeacherIdentity {
  const { user } = useAuthContext();

  return useMemo(() => {
    const school = localData.retrieve<SchoolInfo>("schoolInfo");
    const firstName = user?.firstName?.trim() || "Teacher";
    const fullName = `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() || "Teacher";
    const initials =
      fullName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join("") || "T";

    const roleData = user?.roleData;
    const classrooms = roleData && isTeacherRoleData(roleData) ? roleData.classrooms : [];
    const classNames = classrooms.map((c) => c.className).filter(Boolean);
    const subjectNames = Array.from(
      new Set(classrooms.flatMap((c) => c.subjects ?? []).map((s) => s.subjectName).filter(Boolean)),
    );

    return {
      firstName,
      fullName,
      initials,
      roleName: user?.roleName,
      roleLabel: (user?.roleName && ROLE_LABELS[user.roleName]) || user?.roleName || "Teacher",
      classNames,
      subjectNames,
      schoolName: school?.schoolName || "Bluethub",
      schoolLogo: school?.logoUrl || undefined,
    };
  }, [user]);
}
