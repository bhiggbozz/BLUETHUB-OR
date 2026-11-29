import { FolderOpen } from "lucide-react";
import { EmptyState, PanelError, SkeletonRows } from "../../component/ui/primitives";
import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import TopicRow from "./topic-row";
import { schoolService } from "@/services/school";
import { getErrorMessage } from "./course-header";
import { isStudentRoleData, useAuthContext } from "@/contexts/auth-context";
import type { Topic } from "../interfaces";

// ---------------------------------------------------------------------------
// Tab
// ---------------------------------------------------------------------------

function TopicsTab() {
  const { subjectId } = useParams();
  const { user } = useAuthContext();

  const [topics, setTopics] = useState<Topic[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [nonce, setNonce] = useState(0);

  const roleData = user?.roleData;
  const studentRoleData = roleData && isStudentRoleData(roleData) ? roleData : null;
  const classroomId = studentRoleData?.classroom.classroomId;

  useEffect(() => {
    if (!subjectId) {
      setErrorMessage("Subject ID is required");
      setLoading(false);
      return;
    }

    // classroomId comes from the auth context, which can still be hydrating
    // on first render — wait for it rather than firing the request with
    // `undefined` and having to refetch a moment later.
    if (!classroomId) return;

    let isMounted = true;

    const loadTopics = async () => {
      setLoading(true);
      setErrorMessage(null);

      try {
        const res = await schoolService.getSubjectCurriculum(subjectId, classroomId);
        if (!isMounted) return;
        setTopics(res.data.data.topics);
      } catch (error) {
        if (!isMounted) return;
        setErrorMessage(getErrorMessage(error, "Something went wrong while loading this subject"));
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadTopics();

    return () => {
      isMounted = false;
    };
  }, [subjectId, classroomId, nonce]);

  const totalLessons = useMemo(
    () => topics.reduce((sum, t) => sum + t.subTopics.length, 0),
    [topics]
  );

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between px-1">
        <h2 className="text-[15px] font-semibold text-[var(--st-text)]">Curriculum</h2>
        {!loading && !errorMessage && topics.length > 0 && (
          <span className="text-xs text-[var(--st-subtle)]">
            {topics.length} topic{topics.length === 1 ? "" : "s"} · {totalLessons} subtopic{totalLessons === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {loading ? (
        <div className="st-card p-5">
          <SkeletonRows rows={5} />
        </div>
      ) : errorMessage ? (
        <div className="st-card p-5">
          <PanelError message={errorMessage} onRetry={() => setNonce((n) => n + 1)} />
        </div>
      ) : topics.length === 0 ? (
        <div className="st-card">
          <EmptyState icon={FolderOpen} title="No topics yet" hint="Topics for this subject will show up here once your teacher sets up the curriculum." />
        </div>
      ) : (
        <ol className="space-y-2.5">
          {topics.map((topic, i) => (
            <TopicRow key={topic.id} topic={topic} index={i + 1} />
          ))}
        </ol>
      )}
    </div>
  );
}

export default TopicsTab;
