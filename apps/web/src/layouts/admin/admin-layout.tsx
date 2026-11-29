import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useOutlet } from "react-router-dom";
import { MotionConfig, motion } from "framer-motion";
import SchoolRef from "@/component/school-ref";
import { AppThemeProvider } from "@/component/shared/app-theme";
import { WorkspaceMobileNav, WorkspaceRail } from "@/component/shell/workspace-rail";
import { useAuthContext } from "@/contexts/auth-context";
import { useCommandPaletteHotkey } from "@/hooks/useCommandPaletteHotkey";
import type { SchoolInfo } from "@/services";
import { localData } from "@/utils";
import { ease } from "@/utils/motion";
import { useAdminRailConfig } from "./shell/admin-shell-config";
import { AdminCommandPalette } from "./shell/command-palette";
import { AdminLogoutDialog } from "./shell/logout-dialog";
import { PendingApprovalsProvider } from "./shell/pending-approvals";
import { AdminTopBar } from "./shell/top-bar";
import "@/pages/teacher/theme/teacher.css";

/**
 * Frame for every /admin page — the same "Chestnut Prism" workspace as the
 * teacher portal: indigo rail, sticky desktop top bar, mobile sheet, ⌘K
 * palette, logout confirmation and section transitions. Pages still receive
 * `openMobileNav` through the outlet context for their own mobile headers.
 */
const AdminLayout = () => (
  <AppThemeProvider>
    <AdminShell />
  </AppThemeProvider>
);

const AdminShell = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuthContext();
  const railConfig = useAdminRailConfig();
  const scrollRef = useRef<HTMLDivElement>(null);

  const [navOpen, setNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const openNav = useCallback(() => setNavOpen(true), []);
  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const togglePalette = useCallback(() => setPaletteOpen((v) => !v), []);
  const requestLogout = useCallback(() => setLogoutOpen(true), []);
  useCommandPaletteHotkey(togglePalette);

  // A school without a logo hasn't finished setup — send admins to branding first.
  useEffect(() => {
    const school = localData.retrieve<SchoolInfo>("schoolInfo");
    if (!school?.logoUrl) navigate("/admin/school-branding");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on entering the console
  }, []);

  // Admin tokens on <html> so portalled menus/dialogs inherit them too.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.adminUi = "";
    return () => {
      delete root.dataset.adminUi;
    };
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  const confirmLogout = () => {
    setLogoutOpen(false);
    logout();
    navigate("/");
  };

  // Keyed on the top-level section only, so the entrance replays when you move
  // between areas but never mid-flow (e.g. registration/student → .../edit).
  const section = pathname.split("/")[2]?.toLowerCase() ?? "home";
  const outlet = useOutlet({ openMobileNav: openNav });

  return (
    <MotionConfig reducedMotion="user">
      <PendingApprovalsProvider>
        <div className="admin-ui flex h-dvh overflow-hidden">
          <WorkspaceRail config={railConfig} onOpenPalette={openPalette} onRequestLogout={requestLogout} />

          <div className="tc-canvas relative flex min-w-0 flex-1 flex-col">
            {/* School wallpaper sits behind (not around) the scroller, so the
                sticky top bar works and page modals still stack above it. */}
            <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
              <SchoolRef mode="wallpaper" className="h-full">
                {null}
              </SchoolRef>
            </div>
            <div aria-hidden className="pointer-events-none absolute inset-0 z-0 bg-[var(--tc-canvas)]/60" />
            <div aria-hidden className="tc-grid-fade pointer-events-none absolute inset-x-0 top-0 z-0 h-72" />

            <div ref={scrollRef} className="tc-scroll relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
              <AdminTopBar onOpenPalette={openPalette} onRequestLogout={requestLogout} />
              <motion.main
                key={section}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.28, ease }}
                className="mx-auto w-full max-w-7xl flex-1 p-2 sm:p-3 lg:px-5 lg:py-4"
              >
                {outlet}
              </motion.main>
            </div>
          </div>
        </div>

        <WorkspaceMobileNav config={railConfig} open={navOpen} onOpenChange={setNavOpen} onOpenPalette={openPalette} onRequestLogout={requestLogout} />
        <AdminCommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onRequestLogout={requestLogout} />
        <AdminLogoutDialog open={logoutOpen} onOpenChange={setLogoutOpen} onConfirm={confirmLogout} />
      </PendingApprovalsProvider>
    </MotionConfig>
  );
};

export default AdminLayout;
