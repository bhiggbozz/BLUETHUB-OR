import { useLocation, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, SearchX } from "lucide-react";
import QuizAttemptPanel from "../component/quiz-attempt-panel";
import { EmptyState } from "../component/ui/primitives";

const StudentQuizPage = () => {
  const { quizCode } = useParams<{ quizCode: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  // Go back to wherever the quiz was opened from (lesson card, quiz list,
  // dashboard); fall back to the quiz list on a direct link.
  const goBack = () => (location.key !== "default" ? navigate(-1) : navigate("/student/Quizzes"));

  return (
    <div className="mx-auto max-w-3xl">
      <button
        type="button"
        onClick={goBack}
        className="mb-4 inline-flex items-center gap-1.5 rounded-full py-1 pr-2 text-sm font-medium text-[var(--st-muted)] transition-colors hover:text-[var(--st-brand-fg)]"
      >
        <ArrowLeft className="size-4" />
        Back
      </button>

      {quizCode ? (
        <QuizAttemptPanel quizCode={quizCode} onClose={goBack} />
      ) : (
        <div className="st-card">
          <EmptyState icon={SearchX} title="Quiz not found" hint="This link is missing a quiz code. Open the quiz from your lessons or quiz list." />
        </div>
      )}
    </div>
  );
};

export default StudentQuizPage;
