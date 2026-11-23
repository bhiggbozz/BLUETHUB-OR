import CalendarTermDashboardCard from "@/pages/calendar/components/calendar-term-dashboard-card";
import StudentLiveClassCard from "@/component/live-class/student-live-class-card";
import ParentQuizDashboardCard from "./parent-quiz-card";
import { useStudentIdentity } from "./shell/use-student-identity";
import { fetchStudentSummary } from "./dashboard/data";
import { DashboardHero } from "./dashboard/hero";
import { PerformancePanel } from "./dashboard/performance-panel";
import { SubjectsPanel } from "./dashboard/subjects-panel";
import { TodoPanel } from "./dashboard/todo-panel";
import { useLoad } from "./ui/use-load";
import { WeekPanel } from "./dashboard/week-panel";

/**
 * Student home. Order follows what a student needs first: what to do next
 * (hero), anything live right now, then pending work, progress, and subjects.
 * Teaser cards hide themselves when they have nothing to say.
 */
const StudentIndex = () => {
  const me = useStudentIdentity();
  const summary = useLoad(fetchStudentSummary);

  return (
    <div className="space-y-6">
      <DashboardHero me={me} summary={summary} />

      <StudentLiveClassCard />

      <div className="grid gap-3 empty:hidden md:grid-cols-2">
        <CalendarTermDashboardCard />
        <ParentQuizDashboardCard />
      </div>

      <WeekPanel />

      <div className="grid gap-6 lg:grid-cols-5">
        <TodoPanel summary={summary} className="lg:col-span-3" />
        <PerformancePanel className="lg:col-span-2" />
      </div>

      <SubjectsPanel subjects={me.subjects} />
    </div>
  );
};

export default StudentIndex;
