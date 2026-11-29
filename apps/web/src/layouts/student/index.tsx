import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useOutlet } from "react-router-dom";
import { MotionConfig, motion } from "framer-motion";
import { Toaster } from "react-hot-toast";
import { useAuthContext } from "@/contexts/auth-context";
import OfflineBanner from "@/component/offline-banner";
import { AppThemeProvider } from "@/component/shared/app-theme";
import { ease } from "@/utils/motion";
import StudentSideBar, { MobileStudentNav } from "@/pages/student/component/side-bar";
import { StudentTopBar } from "@/pages/student/component/shell/top-bar";
import { StudentCommandPalette, useCommandPaletteHotkey } from "@/pages/student/component/shell/command-palette";
import { StudentLogoutDialog } from "@/pages/student/component/shell/logout-dialog";
import "@/pages/student/theme/student.css";

/**
 * Frame for every /student page: rail, sticky top bar, mobile sheet, ⌘K
 * palette, logout confirmation and section transitions.
 */
/** Light/Dark/System (shared with the calendar + admin via AppThemeProvider). */
const StudentsLayout = () => (
  <AppThemeProvider>
    <StudentShell />
  </AppThemeProvider>
);

const StudentShell = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuthContext();
  const scrollRef = useRef<HTMLDivElement>(null);

  const [navOpen, setNavOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const openNav = useCallback(() => setNavOpen(true), []);
  const openPalette = useCallback(() => setPaletteOpen(true), []);
  const togglePalette = useCallback(() => setPaletteOpen((v) => !v), []);
  const requestLogout = useCallback(() => setLogoutOpen(true), []);
  useCommandPaletteHotkey(togglePalette);

  // Student tokens for ui-kit primitives, including portalled menus/dialogs.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.studentUi = "";
    return () => {
      delete root.dataset.studentUi;
    };
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  const confirmLogout = () => {
    setLogoutOpen(false);
    logout();
    navigate("/auth", { replace: true });
  };

  // Pages pass state between nested routes (e.g. assessment → attempt), so the
  // entrance animation is keyed on the top-level section only: it replays when
  // you move to a different section, never in the middle of a flow.
  const section = pathname.split("/")[2]?.toLowerCase() ?? "home";
  const outlet = useOutlet({ openMobileNav: openNav });

  return (
    <MotionConfig reducedMotion="user">
      <div className="student-ui flex h-dvh overflow-hidden">
        <StudentSideBar onOpenPalette={openPalette} onRequestLogout={requestLogout} />

        <div ref={scrollRef} className="st-canvas st-scroll relative flex min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
          <div aria-hidden className="st-grid-fade pointer-events-none absolute inset-x-0 top-0 h-80" />
          <StudentTopBar onOpenNav={openNav} onOpenPalette={openPalette} onRequestLogout={requestLogout} />
          <OfflineBanner />
          <motion.main
            key={section}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease }}
            className="relative mx-auto w-full max-w-[1320px] flex-1 px-3 py-4 sm:px-5 sm:py-6 lg:px-8"
          >
            {outlet}
          </motion.main>
        </div>
      </div>

      <MobileStudentNav open={navOpen} onOpenChange={setNavOpen} onOpenPalette={openPalette} onRequestLogout={requestLogout} />
      <StudentCommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onRequestLogout={requestLogout} />
      <StudentLogoutDialog open={logoutOpen} onOpenChange={setLogoutOpen} onConfirm={confirmLogout} />

      {/* Student pages report errors/success with react-hot-toast, whose
          Toaster isn't mounted app-wide (App.tsx mounts the sonner one). */}
      <Toaster
        position="bottom-center"
        toastOptions={{
          duration: 4000,
          style: {
            borderRadius: "14px",
            background: "#141a3d",
            color: "#fff",
            fontSize: "13.5px",
            padding: "10px 14px",
            boxShadow: "0 18px 40px -18px rgba(20,26,61,0.6)",
          },
          success: { iconTheme: { primary: "#34d399", secondary: "#141a3d" } },
          error: { iconTheme: { primary: "#fb7185", secondary: "#141a3d" } },
        }}
      />
    </MotionConfig>
  );
};

export default StudentsLayout;
