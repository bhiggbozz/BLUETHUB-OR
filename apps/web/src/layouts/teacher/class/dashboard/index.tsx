import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useOutlet } from "react-router-dom";
import { MotionConfig, motion } from "framer-motion";
import SchoolRef from "@/component/school-ref";
import { AppThemeProvider } from "@/component/shared/app-theme";
import { useAuthContext } from "@/contexts/auth-context";
import { useCommandPaletteHotkey } from "@/hooks/useCommandPaletteHotkey";
import { ease } from "@/utils/motion";
import { TeacherMobileNav, TeacherRail } from "@/layouts/teacher/shell/side-bar";
import { TeacherTopBar } from "@/layouts/teacher/shell/top-bar";
import { TeacherCommandPalette } from "@/layouts/teacher/shell/command-palette";
import { TeacherLogoutDialog } from "@/layouts/teacher/shell/logout-dialog";
import { PendingUploadsProvider } from "@/layouts/teacher/shell/pending-uploads";
import "@/pages/teacher/theme/teacher.css";

/**
 * Frame for every /teacher page: indigo rail, sticky desktop top bar, mobile
 * sheet, ⌘K palette, logout confirmation and section transitions. Pages still
 * receive `openMobileNav` through the outlet context for their own headers.
 * Light/Dark/System comes from the shared AppThemeProvider (same preference
 * as the student portal, admin and calendar).
 */
const TeacherLayout = () => (
  <AppThemeProvider>
    <TeacherShell />
  </AppThemeProvider>
);

const TeacherShell = () => {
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

  // Teacher tokens on <html> so portalled menus/dialogs inherit them too.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.teacherUi = "";
    return () => {
      delete root.dataset.teacherUi;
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
  // between areas but never mid-flow (e.g. assessment → assessment/review).
  const section = pathname.split("/")[2]?.toLowerCase() ?? "home";
  const outlet = useOutlet({ openMobileNav: openNav });

  return (
    <MotionConfig reducedMotion="user">
      <PendingUploadsProvider>
        <div className="teacher-ui flex h-dvh overflow-hidden">
          <TeacherRail onOpenPalette={openPalette} onRequestLogout={requestLogout} />

          <div className="tc-canvas relative flex min-w-0 flex-1 flex-col">
            {/* School wallpaper sits behind (not around) the scroller, so the
                sticky top bar works and page modals still stack above it. */}
            <div aria-hidden className="pointer-events-none absolute inset-0 z-0">
              <SchoolRef mode="wallpaper" className="h-full">
                {null}
              </SchoolRef>
            </div>
            {/* Veil: keeps the school photo as a soft backdrop instead of
                competing with text that sits directly on the canvas. */}
            <div aria-hidden className="pointer-events-none absolute inset-0 z-0 bg-[var(--tc-canvas)]/60" />
            <div aria-hidden className="tc-grid-fade pointer-events-none absolute inset-x-0 top-0 z-0 h-72" />

            <div ref={scrollRef} className="tc-scroll relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
              <TeacherTopBar onOpenPalette={openPalette} onRequestLogout={requestLogout} />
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

        <TeacherMobileNav open={navOpen} onOpenChange={setNavOpen} onOpenPalette={openPalette} onRequestLogout={requestLogout} />
        <TeacherCommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} onRequestLogout={requestLogout} />
        <TeacherLogoutDialog open={logoutOpen} onOpenChange={setLogoutOpen} onConfirm={confirmLogout} />
      </PendingUploadsProvider>
    </MotionConfig>
  );
};

export default TeacherLayout;
