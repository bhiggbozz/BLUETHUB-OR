import { useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@bluethub/ui-kit";
import { BookOpen, FileText, LayoutGrid, ListChecks } from "lucide-react";
import { BackLink, PanelError } from "../../component/ui/primitives";
import { useSubjectData } from "../use-subject-data";
import CourseHeader from "./course-header";
import OverviewTab from "./overview-tab";
import TopicsTab from "./topics-tab";
import AssessmentsTab from "./assessments-tab";
import PdfsTab from "./pdfs-tab";

type TabKey = "overview" | "topics" | "quizzes" | "materials";

const TABS: { value: TabKey; label: string; icon: React.ElementType }[] = [
  { value: "overview", label: "Overview", icon: LayoutGrid },
  { value: "topics", label: "Topics", icon: BookOpen },
  { value: "quizzes", label: "Quizzes", icon: ListChecks },
  { value: "materials", label: "Materials", icon: FileText },
];

export default function SubjectList() {
  const { subjectId = "" } = useParams<{ subjectId: string }>();
  const subjectName = (useLocation().state as { subjectName?: string } | null)?.subjectName;
  const data = useSubjectData(subjectId);
  const [tab, setTab] = useState<TabKey>("overview");

  return (
    <div className="mx-auto max-w-5xl">
      <BackLink to="/student/my-course" label="All subjects" />
      <CourseHeader subjectId={subjectId} subjectName={subjectName} data={data} />

      {data.error ? (
        <div className="st-card mt-5 p-5">
          <PanelError message={data.error} onRetry={data.reload} />
        </div>
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} className="mt-5 gap-5">
          <TabsList className="grid h-auto group-data-[orientation=horizontal]/tabs:h-auto w-full grid-cols-4 rounded-xl bg-white p-1 shadow-[var(--st-shadow-sm)] ring-1 ring-[var(--st-line)]">
            {TABS.map(({ value, label, icon: Icon }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="h-10 gap-1.5 rounded-lg text-xs data-[state=active]:bg-[#4F61E8] data-[state=active]:text-white dark:data-[state=active]:bg-[#4F61E8] dark:data-[state=active]:text-white dark:data-[state=active]:border-transparent data-[state=active]:shadow-[0_8px_18px_-10px_rgba(79,97,232,0.9)] sm:text-sm"
              >
                <Icon className="hidden size-4 sm:block" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="overview" className="mt-0">
            <OverviewTab subjectId={subjectId} data={data} onOpenTab={setTab} />
          </TabsContent>
          <TabsContent value="topics" className="mt-0">
            <TopicsTab />
          </TabsContent>
          <TabsContent value="quizzes" className="mt-0">
            <AssessmentsTab data={data} />
          </TabsContent>
          <TabsContent value="materials" className="mt-0">
            <PdfsTab data={data} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
