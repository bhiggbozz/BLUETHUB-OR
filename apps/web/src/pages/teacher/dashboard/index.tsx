import { useCallback, useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useAuthContext } from "@/contexts/auth-context";
import { performanceService } from "@/services/performance";
import { TeacherMobileHeader } from "@/layouts/teacher/shell/top-bar";
import { usePendingUploads } from "@/layouts/teacher/shell/pending-uploads";
import TeacherAppBar from "./teacher-app-bar";
import { KpiGrid, QuickActions, type TeacherNavbarDto } from "./activity";
import { FocusPanel } from "./focus-panel";
import HeadTeacherDashboard from "./head-teacher-dashboard";

/** One honest sentence about the day, built only from real counts. */
function buildSummary(stats: TeacherNavbarDto | null, uploads: number): string {
  if (!stats) return "Here's your teaching workspace for today.";
  const parts: string[] = [];
  if (stats.classesToday) parts.push(`${stats.classesToday} class${stats.classesToday === 1 ? "" : "es"} today`);
  if (stats.pendingGradingItems) parts.push(`${stats.pendingGradingItems} submission${stats.pendingGradingItems === 1 ? "" : "s"} to grade`);
  if (uploads) parts.push(`${uploads} recording${uploads === 1 ? "" : "s"} to upload`);
  if (parts.length === 0) return "You're all caught up — a good moment to plan your next lesson.";
  return `You have ${parts.join(", ").replace(/, ([^,]*)$/, " and $1")}.`;
}

const SubjectTeacherDashboard = () => {
  const { user } = useAuthContext();
  const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>();
  const { stats: uploads } = usePendingUploads();

  const [stats, setStats] = useState<TeacherNavbarDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(false);
    try {
      const res = await performanceService.getNavbar();
      if (res.data.status === "failed") throw new Error(res.data.responseMessage);
      setStats(res.data.data as TeacherNavbarDto);
    } catch (err) {
      console.error("Failed to fetch dashboard stats:", err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStats();
  }, [fetchStats]);

  return (
    <div className="space-y-3 pb-6 sm:space-y-4">
      <TeacherMobileHeader title="Dashboard" onOpenNav={openMobileNav} />
      <TeacherAppBar summary={loading ? undefined : buildSummary(stats, uploads.sessions)} />
      <KpiGrid stats={stats} loading={loading} error={error} onRetry={fetchStats} roleName={user?.roleName} />
      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="order-2 lg:order-1">
          <QuickActions />
        </div>
        <div className="order-1 lg:order-2">
          <FocusPanel stats={stats} loading={loading} />
        </div>
      </div>
    </div>
  );
};

const TeacherDashboard = () => {
  const { user } = useAuthContext();
  if (user?.roleName === "HeadTeacher" || user?.roleName === "ClassTeacher") {
    return <HeadTeacherDashboard />;
  }
  return <SubjectTeacherDashboard />;
};

export default TeacherDashboard;
