import { useMemo } from "react";
import { isStudentRoleData, useAuthContext, type Subject } from "@/contexts/auth-context";
import { localData } from "@/utils";
import type { SchoolInfo } from "@/services";

export interface StudentIdentity {
  fullName: string;
  firstName: string;
  initials: string;
  className: string | null;
  profileImage: string | null;
  subjects: Subject[];
  school: SchoolInfo | null;
}

/** Everything the shell and dashboard show about the signed-in student, derived once. */
export function useStudentIdentity(): StudentIdentity {
  const { user } = useAuthContext();

  return useMemo(() => {
    const roleData = user?.roleData && isStudentRoleData(user.roleData) ? user.roleData : null;
    const fullName = [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.userName || "Student";
    const initials =
      fullName
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0])
        .join("")
        .toUpperCase() || "ST";

    // Major + minor is the canonical list; `subjects` is an older shape some
    // payloads still send. De-dupe by id either way.
    const merged = [...(roleData?.majorSubjects ?? []), ...(roleData?.minorSubjects ?? [])];
    const source = merged.length > 0 ? merged : roleData?.subjects ?? [];
    const subjects = Array.from(new Map(source.map((s) => [s.subjectId, s])).values());

    return {
      fullName,
      firstName: user?.firstName || fullName.split(" ")[0],
      initials,
      className: roleData?.classroom?.className ?? null,
      profileImage: user?.profileImage ?? null,
      subjects,
      school: localData.retrieve<SchoolInfo>("schoolInfo") ?? null,
    };
  }, [user]);
}
