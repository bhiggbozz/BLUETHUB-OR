import { Check, ClipboardCopy } from "lucide-react";
import toast from "react-hot-toast";
import type { SubjectQuizItemDto } from "@/services/quiz";
import { useState } from "react";

interface SubtopicInfo {
  name: string;
  topicName: string;
}

interface CardProps {
  quiz: SubjectQuizItemDto;
  subtopic?: SubtopicInfo;
  onViewDetails: (quizCode: string, quiz: SubjectQuizItemDto) => void;
}

const Card = ({ quiz, subtopic, onViewDetails }: CardProps) => {
  const [copied, setCopied] = useState(false);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(quiz.quizCode);
      setCopied(true);
      toast.success("Quiz code copied!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy");
    }
  };

  return (
    <div className="border-t-[3px] border-r-[3px] border-b border-l border-[var(--tc-brand)] rounded-md overflow-hidden">
      <div className="px-[18px] space-y-1 pt-[17px]">
        <div className="flex items-center justify-between">
          <h3 className="text-emerald-800 font-bold text-[11px] rounded-[6px] bg-emerald-50 py-1 px-2">
            {quiz.quizCode}
          </h3>
          <div className={`flex items-center gap-1.5 rounded-[20px] py-1 px-2.5 ${quiz.attemptStatus.completedAttempts > 0 ? "bg-emerald-50" : "bg-amber-50"
            }`}>
            <span className={`w-[5px] h-[5px] rounded-full p-[5px] ${quiz.attemptStatus.completedAttempts > 0 ? "bg-emerald-700" : "bg-amber-500"
              }`} />
            <h3 className={`font-medium text-xs ${quiz.attemptStatus.completedAttempts > 0 ? "text-emerald-800" : "text-amber-700"}`}>
              {quiz.attemptStatus.completedAttempts > 0 ? "Attempted" : "Pending"}
            </h3>
          </div>
        </div>

        <div className="py-[5px]">
          <h2 className="text-[var(--tc-ink)] font-semibold text-sm leading-5">
            {quiz.lessonTitle || "Untitled Quiz"}
          </h2>
        </div>
        {subtopic && (
          <p className="text-[var(--tc-subtle)] font-normal text-xs">
            {subtopic.topicName}{subtopic.topicName && subtopic.name !== "General" ? " · " : ""}{subtopic.name !== "General" ? subtopic.name : ""}
          </p>
        )}
        <div className="mt-1">
          <p className="text-[var(--tc-subtle)] font-normal text-xs">
            {quiz.totalQuestions} questions · {quiz.config.timeLimitMinutes ? `${quiz.config.timeLimitMinutes} min` : "No time limit"}
          </p>
        </div>

        <div className="pt-2 grid grid-cols-3 items-center gap-2">
          <div className="bg-[var(--tc-sunken)] rounded-[8px] py-2 px-2.5">
            <h2 className="text-[var(--tc-ink)] font-bold text-[15px]">{quiz.totalQuestions}</h2>
            <p className="text-[var(--tc-subtle)] font-normal text-[11px]">Questions</p>
          </div>
          <div className="bg-[var(--tc-sunken)] rounded-[8px] py-2 px-2.5">
            <h2 className="text-[var(--tc-ink)] font-bold text-[15px]">{quiz.attemptStatus.completedAttempts}</h2>
            <p className="text-[var(--tc-subtle)] font-normal text-[11px]">Attempts</p>
          </div>
          <div className="bg-[var(--tc-sunken)] rounded-[8px] py-2 px-2.5">
            <h2 className="text-[var(--tc-ink)] font-bold text-[15px]">
              {quiz.bestScorePercent !== null ? `${quiz.bestScorePercent.toFixed(0)}%` : "—"}
            </h2>
            <p className="text-[var(--tc-subtle)] font-normal text-[11px]">Best Score</p>
          </div>
        </div>
      </div>

      <div className="bg-[var(--tc-sunken)] border border-[var(--tc-line)] flex justify-end items-center py-3 px-[18px] gap-2">
        <button
          onClick={() => onViewDetails(quiz.quizCode, quiz)}
          className="bg-white border border-[var(--tc-line)] rounded-[7px] py-[4px] px-3"
        >
          <span className="text-[var(--tc-muted)] font-medium text-xs">View Details</span>
        </button>
        <button
          onClick={handleCopyId}
          className={`rounded-[7px] py-[4px] px-3 transition-all duration-200 ${copied
              ? "bg-green-600"
              : "bg-chestnut hover:bg-chestnut/90 active:scale-95"
            }`}
        >
          <span className="text-white font-medium text-xs flex items-center gap-1">
            {copied ? (
              <>
                <Check className="h-3 w-3" />
                Copied!
              </>
            ) : (
              <>
                <ClipboardCopy className="h-3 w-3" />
                Copy ID
              </>
            )}
          </span>
        </button>
      </div>
    </div>
  );
};

export default Card;
