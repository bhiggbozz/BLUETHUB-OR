import { useMemo } from "react";
import { WorkspaceMobileNav, WorkspaceRail, type WorkspaceRailConfig } from "@/component/shell/workspace-rail";
import { TEACHER_NAV } from "./nav-items";
import { useTeacherIdentity } from "./use-teacher-identity";

interface ShellActions {
  onOpenPalette: () => void;
  onRequestLogout: () => void;
}

/** Teacher configuration of the shared workspace rail. */
function useTeacherRailConfig(): WorkspaceRailConfig {
  const me = useTeacherIdentity();
  return useMemo(
    () => ({
      nav: TEACHER_NAV,
      identity: {
        fullName: me.fullName,
        initials: me.initials,
        roleName: me.roleName,
        roleLabel: me.roleLabel,
        chips: me.classNames,
        emptyChipsLabel: "No class assigned yet",
        schoolName: me.schoolName,
        schoolLogo: me.schoolLogo,
      },
      homePath: "/teacher",
      spaceLabel: "Teacher space",
      navLabel: "Teacher",
      collapseKey: "navVNextT",
      idPrefix: "tc",
      settings: "soon",
    }),
    [me],
  );
}

export function TeacherRail(props: ShellActions) {
  return <WorkspaceRail {...props} config={useTeacherRailConfig()} />;
}

export function TeacherMobileNav(props: ShellActions & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return <WorkspaceMobileNav {...props} config={useTeacherRailConfig()} />;
}
