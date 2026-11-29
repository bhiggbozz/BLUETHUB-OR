import AdminAppbar from "./app-bar";
import Charts from "./charts";
import SchoolProgress from "./school-progress";
import { SchoolAtAGlance } from "./component/school-at-a-glance";
// import { RecentActivity } from "./component/recent-activity";
// import { PendingLessonApprovals } from "./component/pending-lesson-approvals";
import { TeacherActivity } from "./component/teacher-activity";
import { ClassroomPerformance } from "./component/classroom-performance";
import { useOutletContext } from "react-router-dom";
import { TeacherMobileHeader } from "@/layouts/teacher/shell/top-bar";

const AdminDashboard = () => {
  // The admin shell owns the mobile nav sheet; this page only opens it.
  const { openMobileNav } = useOutletContext<{ openMobileNav?: () => void }>() ?? {};

  return (
    <div className="font-poppins w-full pb-6">
      <div>
        {/* Phones/tablets: same compact bar as every admin page (desktop uses the shell's top bar). */}
        <div className="mb-3 lg:hidden">
          <TeacherMobileHeader title="Dashboard" onOpenNav={openMobileNav} />
        </div>

        {/* ── Page Body ── */}
        <div className="flex flex-col gap-3 md:gap-4">
          <AdminAppbar />
          <SchoolProgress />
          <TeacherActivity />
          <Charts />
          <ClassroomPerformance />

          {/* ── Bottom section: stacked on mobile, side-by-side on md+ ── */}
          <div>
            {/* <div className="w-full lg:flex-1 min-w-0">
              <PendingLessonApprovals />
            </div> */}
            {/* <div className="flex flex-col gap-4 w-full lg:w-[38%] lg:shrink-0"> */}
              <SchoolAtAGlance />
              {/* <RecentActivity /> */}
            {/* </div> */}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
