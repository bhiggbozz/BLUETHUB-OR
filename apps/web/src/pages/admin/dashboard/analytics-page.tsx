import { BarChart3 } from "lucide-react";
import SchoolProgress from "./school-progress";
import { TeacherActivity } from "./component/teacher-activity";
import { ClassroomPerformance } from "./component/classroom-performance";
import Charts from "./charts";
import { WorkspacePageHeader } from "@/pages/teacher/component/ui/primitives";

/** School-wide analytics: the dashboard's progress, activity and performance widgets in full. */
const AdminAnalytics = () => (
  <div className="font-poppins pb-6">
    <WorkspacePageHeader
      eyebrow="Overview"
      title="School analytics"
      description="Progress, teacher activity and classroom performance across the whole school."
      icon={BarChart3}
    />
    <div className="flex flex-col gap-4">
      <SchoolProgress />
      <TeacherActivity />
      <Charts />
      <ClassroomPerformance />
    </div>
  </div>
);

export default AdminAnalytics;
