import { useEffect, useRef, useState } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import toast from "react-hot-toast";
import { AxiosError } from "axios";
import {
  AlertCircle, CheckCircle2, FileStack, Loader2, Pencil, Plus, RotateCw, Trash2,
} from "lucide-react";
import {
  questionJobService,
  type JobSummaryDto,
  type JobPreviewResponseData,
} from "@/services/question-job";
import { questionService, type CreateOptionPayload } from "@/services/question";
import { useAuthContext } from "@/contexts/auth-context";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Textarea,
} from "@bluethub/ui-kit";
import { useNavigate, useOutletContext } from "react-router-dom";
import PageHeader from "@/component/page-header";

// ── Types ─────────────────────────────────────────────────────────────────────
interface ContentPart {
  type: "text" | "latex" | "image";
  value?: string;
  display?: "block" | "inline";
}

interface EditableOption {
  id: string;
  label: string;
  text: string;
  isCorrect: boolean;
}

interface EditableQuestion {
  localId: string;
  id: string;
  questionNumber: number;
  questionType: number;
  questionTypeName: string;
  questionHtml: string;
  questionText: string;
  contentParts: ContentPart[];
  hasLatex: boolean;
  hasImages: boolean;
  hasMedia: boolean;
  correctAnswer: string | null;
  difficultyLevel: number;
  marksAllocation: number;
  status: number;
  statusName: string;
  subTopicName?: string;
  topicName?: string;
  // What this question is actually filed under — from the preview response
  // (per-question id, falling back to the job's own filing), never from a
  // page-level dropdown. Save is blocked if any of these is missing.
  classroomId?: string;
  subjectId?: string;
  topicId?: string | null;
  subTopicId?: string;
  creationDate: string;
  options: EditableOption[];
}

// ── Constants ─────────────────────────────────────────────────────────────────
const EMPTY_GUID = "00000000-0000-0000-0000-000000000000";

const isUsableGuid = (value?: string | null): value is string => !!value && value !== EMPTY_GUID;

const QUESTION_TYPE_CHOICES = [
  { value: 1, label: "Multiple Choice" },
  { value: 2, label: "Short Answer" },
  { value: 3, label: "Essay" },
  { value: 4, label: "True / False" },
];

const DIFFICULTY_LABELS: Record<number, string> = { 1: "Easy", 2: "Medium", 3: "Hard", 4: "Expert" };

// ── Utilities ──────────────────────────────────────────────────────────────────
const stripHtml = (html: string) => html.replace(/<[^>]*>/g, "").trim();

const nextOptionLabel = (index: number) => String.fromCharCode(65 + index);

const sanitizePlainTextInput = (text: string) =>
  text.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();

const sanitizeQuestionTextForSave = (text: string) =>
  text.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();

const isOptionQuestionType = (questionType: number) => questionType === 1 || questionType === 4;

const parseContentParts = (parts: unknown): ContentPart[] => {
  if (!Array.isArray(parts)) return [];
  return (parts as Record<string, unknown>[]).map((part) => ({
    type: (part?.type as ContentPart["type"]) ?? "text",
    value: String(part?.value ?? part?.text ?? ""),
    display: part?.display as ContentPart["display"],
  }));
};

const renderLatex = (expr: string, displayMode: boolean) => {
  try { return katex.renderToString(expr, { displayMode, throwOnError: false }); }
  catch { return expr; }
};

const getQuestionTypeName = (type: number) => {
  switch (type) {
    case 1: return "MultipleChoice";
    case 2: return "ShortAnswer";
    case 3: return "Essay";
    case 4: return "TrueFalse";
    default: return "Unknown";
  }
};

// Convert string questionType from API ("Objective", "Theory", "TrueFalse") → number
const parseQuestionTypeFromApi = (raw: unknown): number => {
  if (typeof raw === "number") return raw;
  switch (String(raw ?? "").toLowerCase()) {
    case "objective": case "multiplechoice": return 1;
    case "shortanswer": return 2;
    case "essay": return 3;
    case "trueorfalse": case "truefalse": return 4;
    default: return 1;
  }
};

// Convert string difficultyLevel from API ("Easy", "Medium", "Hard", "Expert") → number
const parseDifficultyFromApi = (raw: unknown): number => {
  if (typeof raw === "number") return Math.min(4, Math.max(1, raw));
  switch (String(raw ?? "").toLowerCase()) {
    case "easy": return 1;
    case "medium": return 2;
    case "hard": return 3;
    case "expert": return 4;
    default: return 1;
  }
};

// Parse contentParts which may arrive as a JSON string or already an array
const parseContentPartsFromApi = (raw: unknown): ContentPart[] => {
  if (Array.isArray(raw)) return parseContentParts(raw);
  if (typeof raw === "string" && raw.trim().startsWith("[")) {
    try { return parseContentParts(JSON.parse(raw)); } catch { /* fall through */ }
  }
  return [];
};

/** Jobs with questions to review (a partial extraction still has some). */
const isReviewable = (status: string) => status === "Completed" || status === "PartiallyCompleted";

const STATUS_STYLE: Record<string, { label: string; variant: "success" | "warning" | "destructive" | "info" | "outline" }> = {
  Completed: { label: "Ready to review", variant: "success" },
  PartiallyCompleted: { label: "Partly extracted", variant: "warning" },
  Processing: { label: "Extracting…", variant: "info" },
  Pending: { label: "Queued", variant: "outline" },
  Failed: { label: "Failed", variant: "destructive" },
};

const formatDateTime = (value?: string | null) => {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

// ── KaTeX renderer ──────────────────────────────────────────────────────────
const renderKatex = (html: string): string => {
  // Replace block math: $$...$$ or \[...\]
  let out = html
    .replace(/\$\$([\s\S]+?)\$\$/g, (_, expr) => {
      try { return katex.renderToString(expr, { displayMode: true, throwOnError: false }); }
      catch { return _; }
    })
    .replace(/\\\[([\s\S]+?)\\\]/g, (_, expr) => {
      try { return katex.renderToString(expr, { displayMode: true, throwOnError: false }); }
      catch { return _; }
    });
  // Replace inline math: $...$ or \(...\)
  out = out
    .replace(/\$([^$\n]+?)\$/g, (_, expr) => {
      try { return katex.renderToString(expr, { displayMode: false, throwOnError: false }); }
      catch { return _; }
    })
    .replace(/\\\((.+?)\\\)/g, (_, expr) => {
      try { return katex.renderToString(expr, { displayMode: false, throwOnError: false }); }
      catch { return _; }
    });
  return out;
};

// ── RenderedHtml ─────────────────────────────────────────────────────────────
const RenderedHtml = ({ html, className = "" }: { html: string; className?: string }) => {
  const processed = renderKatex(html);
  return (
    <div
      className={`prose prose-sm max-w-none ${className}`}
      dangerouslySetInnerHTML={{ __html: processed }}
    />
  );
};

// ── Main component ─────────────────────────────────────────────────────────
const ADMIN_ROLES = ["SuperAdministrator", "Administrator"];

interface PreviewFiling {
  classroomId?: string;
  classroomName?: string;
  subjectId?: string;
  subjectName?: string;
  topicId?: string;
  topicName?: string;
  subTopicId?: string;
  subTopicName?: string;
}

const MyUploads = () => {
  const navigate= useNavigate()
  const { user } = useAuthContext();
  const isAdmin = ADMIN_ROLES.includes(user?.roleName ?? "");
  const [jobs, setJobs] = useState<JobSummaryDto[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [summary, setSummary] = useState({ total: 0, pending: 0, processing: 0, completed: 0, failed: 0 });
  const [previewLoading, setPreviewLoading] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isSavingEditedQuestions, setIsSavingEditedQuestions] = useState(false);
  const [previewScanSessionId, setPreviewScanSessionId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Applied to every question confirmed from this upload session — they all
  // came from one scan the admin chose to mark, so this is a batch-level
  // toggle rather than a per-question one.
  const [isAdminOnly, setIsAdminOnly] = useState(false);
  const [editableQuestions, setEditableQuestions] = useState<EditableQuestion[]>([]);
  const [previewJob, setPreviewJob] = useState<JobSummaryDto | null>(null);
  // The job's own filing (classroom/subject/topic/sub-topic), as returned by
  // GET /api/questionjob/{jobId}/preview — read-only, displayed to the
  // teacher, and the only source used when saving. Never a dropdown.
  const [previewFiling, setPreviewFiling] = useState<PreviewFiling | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchJobs = async (silent = false) => {
    if (!silent) setLoadingJobs(true);
    try {
      const { data } = await questionJobService.getMyJobs();
      const jobList = Array.isArray(data.jobs) ? data.jobs : [];
      setJobs(jobList);
      setSummary({
        total: data.totalCount ?? jobList.length,
        pending: data.pendingCount ?? 0,
        processing: jobList.filter((j) => j.status === "Processing").length,
        completed: data.completedCount ?? 0,
        failed: data.failedCount ?? 0,
      });
    } catch {
      toast.error("Failed to load jobs");
    } finally {
      if (!silent) setLoadingJobs(false);
    }
  };

  const fetchStatuses = () => fetchJobs(true);

  const [retryingId, setRetryingId] = useState<string | null>(null);
  const handleRetry = async (jobId: string) => {
    setRetryingId(jobId);
    try {
      await questionJobService.retryJob(jobId);
      toast.success("Extraction restarted");
      void fetchJobs(true);
    } catch (err) {
      const e = err as AxiosError<{ responseMessage?: string }>;
      toast.error(e.response?.data?.responseMessage ?? "The job couldn't be restarted. Try again.");
    } finally {
      setRetryingId(null);
    }
  };

  const confirmProcessedJobDirect = async (jobId: string) => {
    await questionJobService.confirmJob(jobId);
  };

  const handleOpenJobPreview = async (job: JobSummaryDto) => {
    setPreviewJob(job);
    setPreviewFiling(null);
    setIsEditMode(false);
    setEditableQuestions([]);
    setPreviewLoading(true);
    try {
      const { data } = await questionJobService.getJobPreview(job.jobId);
      const jobData = (data.data ?? data) as unknown as JobPreviewResponseData;
      const rawQuestions = jobData?.questions ?? [];
      setPreviewScanSessionId(jobData?.scanSessionId ?? null);
      setPreviewFiling({
        classroomId: jobData?.classroomId,
        classroomName: jobData?.classroomName,
        subjectId: jobData?.subjectId,
        subjectName: jobData?.subjectName,
        topicId: jobData?.topicId,
        topicName: jobData?.topicName,
        subTopicId: jobData?.subTopicId,
        subTopicName: jobData?.subTopicName,
      });
      const mapped: EditableQuestion[] = rawQuestions.map((q, index) => {
        // The API may return questionType as a string ("Objective") or number
        const questionType = parseQuestionTypeFromApi((q as unknown as Record<string, unknown>).questionType ?? q.questionType);
        const difficultyLevel = parseDifficultyFromApi((q as unknown as Record<string, unknown>).difficultyLevel ?? q.difficultyLevel);
        // contentParts may be a JSON string on the wire
        const rawParts = (q as unknown as Record<string, unknown>).contentParts;
        const parsedParts = parseContentPartsFromApi(rawParts);
        // questionHtml comes directly from the API
        const questionHtml = String((q as unknown as Record<string, unknown>).questionHtml ?? "");
        // Use the HTML-stripped text for the editable text field; fall back to title/textContent
        const questionText = stripHtml(questionHtml) || (q.textContent ?? (q as unknown as Record<string, unknown>).title as string ?? "");
        const hasLatex = !!((q as unknown as Record<string, unknown>).hasLatex ?? false);
        const hasImages = !!((q as unknown as Record<string, unknown>).hasImages ?? false);
        // questionNumber may come from the API
        const questionNumber = Number((q as unknown as Record<string, unknown>).questionNumber ?? index + 1);

        return {
          localId: crypto.randomUUID(),
          id: "",
          questionNumber,
          questionType,
          questionTypeName: getQuestionTypeName(questionType),
          questionHtml,
          questionText,
          contentParts: parsedParts,
          hasLatex,
          hasImages,
          hasMedia: hasImages,
          correctAnswer: null,
          difficultyLevel,
          marksAllocation: q.marksAllocation ?? 1,
          status: 1,
          statusName: "Draft",
          subTopicName: job.subTopicName ?? "",
          topicName: job.topicName ?? "",
          // Per-question filing wins over the job-level filing when the
          // backend returns both — otherwise fall back to the job's own.
          classroomId: q.classroomId ?? jobData?.classroomId,
          subjectId: q.subjectId ?? jobData?.subjectId,
          topicId: q.topicId ?? jobData?.topicId ?? null,
          subTopicId: q.subTopicId ?? jobData?.subTopicId,
          creationDate: new Date().toISOString(),
          options: (q.options ?? []).map((opt, i) => ({
            id: crypto.randomUUID(),
            label: nextOptionLabel(i),
            text: opt.optionText ?? "",
            isCorrect: opt.isCorrect ?? false,
          })),
        };
      });
      setEditableQuestions(mapped);
    } catch (err) {
      const e = err as AxiosError<{ responseMessage?: string }>;
      toast.error(e.response?.data?.responseMessage ?? "Failed to load job questions");
      setPreviewJob(null);
      setPreviewFiling(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  const renumberQuestions = (questions: EditableQuestion[]) =>
    questions.map((question, index) => ({
      ...question,
      questionNumber: index + 1,
      options: question.options.map((option, optionIndex) => ({
        ...option,
        label: nextOptionLabel(optionIndex),
      })),
    }));

  const updateQuestion = (localId: string, updates: Partial<EditableQuestion>) => {
    setEditableQuestions((prev) =>
      prev.map((question) => (question.localId === localId ? { ...question, ...updates } : question)),
    );
  };

  const updateQuestionType = (localId: string, questionType: number) => {
    setEditableQuestions((prev) =>
      prev.map((question) => {
        if (question.localId !== localId) return question;

        if (questionType === 4) {
          return {
            ...question,
            questionType,
            questionTypeName: "TrueFalse",
            options: [
              { id: crypto.randomUUID(), label: "A", text: "True", isCorrect: question.options[0]?.isCorrect ?? false },
              { id: crypto.randomUUID(), label: "B", text: "False", isCorrect: question.options[1]?.isCorrect ?? false },
            ],
          };
        }

        if (questionType === 1) {
          const base = question.options.length >= 2 ? question.options : [
            { id: crypto.randomUUID(), label: "A", text: "", isCorrect: false },
            { id: crypto.randomUUID(), label: "B", text: "", isCorrect: false },
          ];
          return {
            ...question,
            questionType,
            questionTypeName: "MultipleChoice",
            options: base.map((option, index) => ({ ...option, label: nextOptionLabel(index) })),
          };
        }

        return {
          ...question,
          questionType,
          questionTypeName:
            questionType === 2 ? "ShortAnswer" : questionType === 3 ? "Essay" : question.questionTypeName,
          options: [],
        };
      }),
    );
  };

  const updateOption = (localId: string, optionId: string, text: string) => {
    setEditableQuestions((prev) =>
      prev.map((question) => {
        if (question.localId !== localId) return question;
        return {
          ...question,
          options: question.options.map((option) =>
            option.id === optionId ? { ...option, text: sanitizePlainTextInput(text) } : option,
          ),
        };
      }),
    );
  };

  const setCorrectOption = (localId: string, optionId: string) => {
    setEditableQuestions((prev) =>
      prev.map((question) => {
        if (question.localId !== localId) return question;
        return {
          ...question,
          options: question.options.map((option) => ({
            ...option,
            isCorrect: option.id === optionId,
          })),
        };
      }),
    );
  };

  const addOption = (localId: string) => {
    setEditableQuestions((prev) =>
      prev.map((question) => {
        if (question.localId !== localId) return question;
        const nextOptions = [
          ...question.options,
          {
            id: crypto.randomUUID(),
            label: nextOptionLabel(question.options.length),
            text: "",
            isCorrect: false,
          },
        ];
        return { ...question, options: nextOptions };
      }),
    );
  };

  const removeOption = (localId: string, optionId: string) => {
    setEditableQuestions((prev) =>
      prev.map((question) => {
        if (question.localId !== localId) return question;
        const filtered = question.options.filter((option) => option.id !== optionId);
        return {
          ...question,
          options: filtered.map((option, index) => ({ ...option, label: nextOptionLabel(index) })),
        };
      }),
    );
  };

  const addQuestion = () => {
    setEditableQuestions((prev) =>
      renumberQuestions([
        ...prev,
        {
          localId: crypto.randomUUID(),
          id: "",
          questionNumber: prev.length + 1,
          questionType: 1,
          questionTypeName: "MultipleChoice",
          questionHtml: "",
          questionText: "",
          contentParts: [],
          hasLatex: false,
          hasImages: false,
          hasMedia: false,
          correctAnswer: null,
          difficultyLevel: 1,
          marksAllocation: 1,
          status: 0,
          statusName: "Draft",
          subTopicName: prev[0]?.subTopicName ?? "",
          topicName: prev[0]?.topicName ?? "",
          creationDate: new Date().toISOString(),
          options: [
            { id: crypto.randomUUID(), label: "A", text: "", isCorrect: false },
            { id: crypto.randomUUID(), label: "B", text: "", isCorrect: false },
          ],
        },
      ]),
    );
  };

  const removeQuestion = (localId: string) => {
    setEditableQuestions((prev) => {
      const next = prev.filter((question) => question.localId !== localId);
      return renumberQuestions(next);
    });
  };

  const buildOptionsPayload = (question: EditableQuestion): CreateOptionPayload[] => {
    if (!isOptionQuestionType(question.questionType)) return [];
    return question.options.map((option, index) => ({
      optionLabel: option.label || nextOptionLabel(index),
      optionText: sanitizePlainTextInput(option.text),
      isCorrect: !!option.isCorrect,
      orderIndex: index + 1,
    }));
  };

  const validateQuestionForSave = (question: EditableQuestion, index: number): string | null => {
    if (!sanitizePlainTextInput(question.questionText)) {
      return `Question ${index + 1}: question text is required.`;
    }

    if ((question.marksAllocation ?? 0) <= 0) {
      return `Question ${index + 1}: marks must be greater than zero.`;
    }

    if (isOptionQuestionType(question.questionType)) {
      const nonEmptyOptions = question.options.filter((option) => sanitizePlainTextInput(option.text));
      if (nonEmptyOptions.length < 2) {
        return `Question ${index + 1}: add at least 2 options.`;
      }

      const correctCount = nonEmptyOptions.filter((option) => option.isCorrect).length;
      if (correctCount !== 1) {
        return `Question ${index + 1}: select exactly one correct answer.`;
      }
    }

    return null;
  };

  const handleSaveEditedQuestions = async () => {
    // Everything below runs synchronously up to setIsSavingEditedQuestions(true)
    // — the button's disabled state doesn't take effect until React repaints,
    // so a fast double-click could otherwise start two full save loops (each
    // POSTing every question) before the first one flips the flag.
    if (isSavingEditedQuestions) return;
    setSaveError(null);

    if (!previewJob) {
      const message = "No active upload job selected.";
      setSaveError(message);
      toast.error(message);
      return;
    }

    if (editableQuestions.length === 0) {
      const message = "No questions to save.";
      setSaveError(message);
      toast.error(message);
      return;
    }

    for (let i = 0; i < editableQuestions.length; i++) {
      const validationError = validateQuestionForSave(editableQuestions[i], i);
      if (validationError) {
        setSaveError(validationError);
        toast.error(validationError);
        return;
      }
    }

    // Classroom/subject/topic/sub-topic come from the job's own filing
    // (resolved per question when the preview loaded), never from a
    // page-level dropdown. A missing id here means the server didn't
    // return filing for this job — there's nothing the teacher can pick to
    // fix that, so this blocks the save with a support message instead of
    // asking them to select anything.
    const missingFilingIndex = editableQuestions.findIndex(
      (q) => !isUsableGuid(q.classroomId) || !isUsableGuid(q.subjectId) || !isUsableGuid(q.subTopicId)
    );
    if (missingFilingIndex !== -1) {
      const message = `Question ${missingFilingIndex + 1} is missing classroom/subject/sub-topic filing from the server. Contact support before saving.`;
      setSaveError(message);
      toast.error(message);
      return;
    }

    const topicName = previewFiling?.topicName || previewJob.topicName || "General";

    setIsSavingEditedQuestions(true);

    try {
      // One request for every question in the job, instead of one POST per
      // question — /api/questions/batch already exists for exactly this.
      const payloads = editableQuestions.map((question, index) => {
        const plainText = sanitizeQuestionTextForSave(question.questionText);
        const firstImageUrl = parseContentParts(question.contentParts)
          .find((part) => part.type === "image" && typeof part.value === "string" && /^https?:\/\//i.test(part.value ?? ""))
          ?.value;

        return {
          clientId: `upload-${previewJob.jobId}-${question.localId}`,
          originDevice: "web",
          createdAtDevice: new Date().toISOString(),
          subjectId: question.subjectId!,
          ...(isUsableGuid(question.topicId) ? { topicId: question.topicId } : {}),
          topic: topicName,
          subTopic: question.subTopicId!,
          classroomId: question.classroomId!,
          title: plainText || `Question ${index + 1}`,
          textContent: plainText,
          questionType: question.questionType,
          difficultyLevel: Math.max(1, Math.min(4, Number(question.difficultyLevel) || 1)),
          marksAllocation: Math.max(1, Math.min(100, Number(question.marksAllocation) || 1)),
          correctAnswer: null,
          options: buildOptionsPayload(question),
          boardSessionId: null,
          snapshotUrl: null,
          snapshotPublicId: null,
          scanSessionId: previewScanSessionId,
          isScanned: true,
          extractedQuestionIndex: (question.questionNumber ?? index + 1) - 1,
          aiConfidenceScore: null,
          imageUrl: typeof firstImageUrl === "string" ? firstImageUrl : null,
          imagePublicId: null,
          isAdminOnly: isAdmin && isAdminOnly,
        };
      });

      // Flat response — results/successCount/etc. sit alongside responseMessage,
      // NOT nested under `.data` (which the backend always sends as null here).
      const response = await questionService.createQuestionsBatch(payloads);
      const results = response.data?.results ?? [];
      const allSucceeded = results.length > 0 && results.every((r) => r.success || r.isDuplicate);

      if (!allSucceeded) {
        const failed = results.filter((r) => !r.success && !r.isDuplicate);
        throw new Error(
          failed.length > 0
            ? `${failed.length} of ${payloads.length} question(s) failed to save.`
            : response.data?.responseMessage ?? "Create questions failed"
        );
      }

      const savedJobId = previewJob.jobId;
      await confirmProcessedJobDirect(savedJobId);

      setJobs((prev) => prev.filter((job) => job.jobId !== savedJobId));
      setIsEditMode(false);
      setPreviewJob(null);
      setPreviewFiling(null);
      setSaveError(null);
      toast.success("Questions saved and job processed.");

      void fetchStatuses();
    } catch (error) {
      const err = error as { response?: { data?: { responseMessage?: string } }; message?: string };
      const message = err?.response?.data?.responseMessage ?? err?.message ?? "Failed to save edited questions.";
      setSaveError(message);
      toast.error(message);
    } finally {
      setIsSavingEditedQuestions(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  useEffect(() => {
    const hasPending = jobs.some(j => j.status === "Pending" || j.status === "Processing");
    if (hasPending) {
      pollRef.current = setInterval(() => fetchJobs(true), 8000);
    } else {
      if (pollRef.current) clearInterval(pollRef.current);
    }
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [jobs]);

  const outlet = useOutletContext<{ openMobileNav?: () => void } | undefined>();
  const uploadPath = isAdmin ? "/admin/assessment/upload-scan" : "/teacher/assessment/upload-scan";
  const filing =
    [previewFiling?.classroomName, previewFiling?.subjectName, previewFiling?.topicName, previewFiling?.subTopicName]
      .map((v) => (v ?? "").trim())
      .filter(Boolean)
      .join(" · ") || [previewJob?.topicName, previewJob?.subTopicName].filter(Boolean).join(" · ");

  const tiles: { label: string; value: number; tone: string }[] = [
    { label: "All uploads", value: summary.total, tone: "text-chestnut" },
    { label: "Queued", value: summary.pending, tone: "text-muted-foreground" },
    { label: "Extracting", value: summary.processing, tone: "text-sky-600 dark:text-sky-400" },
    { label: "Ready", value: summary.completed, tone: "text-emerald-600 dark:text-emerald-400" },
    { label: "Failed", value: summary.failed, tone: "text-red-500 dark:text-red-400" },
  ];

  return (
    <div className="font-poppins">
      <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
        <PageHeader
          title="My uploads"
          description="Files sent for question extraction. Review and confirm the questions to add them to the bank."
          icon={FileStack}
          onMenu={outlet?.openMobileNav}
          onBack={() => navigate(-1)}
        />

        <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
          {/* ── Counts ── */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {tiles.map((t) => (
              <Card key={t.label} className="gap-1 p-3 sm:p-4">
                <span className="text-[11px] font-medium text-muted-foreground">{t.label}</span>
                <span className={`text-2xl font-semibold tabular-nums ${t.tone}`}>
                  {loadingJobs ? <span aria-hidden className="inline-block h-7 w-8 animate-pulse rounded-md bg-muted align-middle" /> : t.value}
                </span>
              </Card>
            ))}
          </div>

          {/* ── Jobs ── */}
          <Card className="gap-0 overflow-hidden py-0">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Uploads</h2>
                <p className="text-[11px] text-muted-foreground">
                  {jobs.some((j) => j.status === "Pending" || j.status === "Processing")
                    ? "Checking for updates every few seconds…"
                    : "Newest first"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => void fetchJobs()} disabled={loadingJobs}>
                  <RotateCw className={loadingJobs ? "animate-spin" : ""} /> Refresh
                </Button>
                <Button size="sm" onClick={() => navigate(uploadPath)}>
                  <Plus /> New upload
                </Button>
              </div>
            </div>

            {loadingJobs && jobs.length === 0 ? (
              <div className="divide-y divide-border">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="space-y-2 px-4 py-4">
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-3 w-1/3" />
                  </div>
                ))}
              </div>
            ) : jobs.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-chestnut/10 text-chestnut">
                  <FileStack className="h-6 w-6" />
                </span>
                <p className="mt-3 text-sm font-semibold text-foreground">No uploads yet</p>
                <p className="mt-1 text-xs text-muted-foreground">Upload a past paper or worksheet and its questions are extracted for you.</p>
                <Button size="sm" className="mt-4" onClick={() => navigate(uploadPath)}>
                  <Plus /> Upload a file
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {jobs.map((job) => {
                  const st = STATUS_STYLE[job.status] ?? { label: job.status, variant: "outline" as const };
                  const reviewable = isReviewable(job.status);
                  return (
                    <li key={job.jobId} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={st.variant}>{st.label}</Badge>
                          <span className="text-[11px] text-muted-foreground">{job.questionType}</span>
                        </div>
                        <p className="mt-1.5 truncate text-sm font-semibold text-foreground">
                          {[job.topicName, job.subTopicName].filter(Boolean).join(" · ") || "Untitled upload"}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {typeof job.extractedCount === "number" && reviewable && `${job.extractedCount} question${job.extractedCount === 1 ? "" : "s"} found · `}
                          Uploaded {formatDateTime(job.createdAt)}
                          {job.completedAt && ` · finished ${formatDateTime(job.completedAt)}`}
                          {(job.attemptCount ?? 0) > 1 && ` · ${job.attemptCount} attempts`}
                        </p>
                        {job.failureReason && (
                          <p className="mt-1 flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400">
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {job.failureReason}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {job.status === "Failed" && (
                          <Button variant="outline" size="sm" onClick={() => void handleRetry(job.jobId)} disabled={retryingId === job.jobId}>
                            {retryingId === job.jobId ? <Loader2 className="animate-spin" /> : <RotateCw />} Retry
                          </Button>
                        )}
                        {reviewable ? (
                          <Button size="sm" onClick={() => void handleOpenJobPreview(job)}>
                            Review questions
                          </Button>
                        ) : job.status !== "Failed" ? (
                          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Working…
                          </span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* ── Review extracted questions ── */}
      <Dialog open={!!previewJob} onOpenChange={(open) => !open && !isSavingEditedQuestions && setPreviewJob(null)}>
        <DialogContent className="flex max-h-[92vh] w-[95%] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
          <DialogHeader className="border-b border-border px-5 py-4 text-left">
            <DialogTitle className="text-base">Review extracted questions</DialogTitle>
            <DialogDescription className="text-xs">
              {filing}
              {previewJob?.questionType ? ` · ${previewJob.questionType}` : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 space-y-3 overflow-y-auto p-5">
            {previewLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-28 w-full rounded-xl" />
                ))}
              </div>
            ) : editableQuestions.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">No questions were found in this file.</p>
            ) : (
              editableQuestions.map((question, index) => (
                <article key={question.localId} className="space-y-3 rounded-xl border border-border p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">Question {question.questionNumber ?? index + 1}</span>
                    <div className="flex items-center gap-1.5">
                      {!isEditMode && (
                        <>
                          <Badge variant="secondary">{QUESTION_TYPE_CHOICES.find((c) => c.value === question.questionType)?.label ?? question.questionTypeName}</Badge>
                          <Badge variant="outline">{DIFFICULTY_LABELS[question.difficultyLevel] ?? "Easy"}</Badge>
                          <Badge variant="outline">
                            {question.marksAllocation} mark{question.marksAllocation === 1 ? "" : "s"}
                          </Badge>
                        </>
                      )}
                      {isEditMode && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => removeQuestion(question.localId)}
                          aria-label={`Remove question ${question.questionNumber ?? index + 1}`}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </div>

                  {!isEditMode ? (
                    <>
                      {/* Question body, as extracted (HTML, LaTeX and images) */}
                      {question.questionHtml?.trim() ? (
                        <div
                          className="prose prose-sm max-w-none text-foreground dark:prose-invert"
                          dangerouslySetInnerHTML={{ __html: renderKatex(question.questionHtml) }}
                        />
                      ) : (
                        <div className="space-y-2 text-sm text-foreground">
                          {parseContentParts(question.contentParts).length === 0 ? (
                            <p dangerouslySetInnerHTML={{ __html: renderKatex(question.questionText || "") }} />
                          ) : (
                            parseContentParts(question.contentParts).map((part, partIndex) => {
                              const key = `${question.localId}-${partIndex}`;
                              if (part.type === "latex") {
                                const isBlock = part.display === "block";
                                return (
                                  <span
                                    key={key}
                                    className={isBlock ? "my-2 block" : "inline"}
                                    dangerouslySetInnerHTML={{ __html: renderLatex(part.value ?? "", isBlock) }}
                                  />
                                );
                              }
                              if (part.type === "image") {
                                const src = part.value ?? "";
                                return /^https?:\/\//i.test(src) ? (
                                  <img key={key} src={src} alt="Question figure" loading="lazy" className="my-2 max-h-64 w-auto rounded-lg border border-border" />
                                ) : (
                                  <p key={key} className="text-xs text-muted-foreground italic">
                                    [Image: {part.value || "not available"}]
                                  </p>
                                );
                              }
                              return <p key={key}>{part.value ?? ""}</p>;
                            })
                          )}
                        </div>
                      )}

                      {/* Answers — visible without entering edit mode */}
                      {isOptionQuestionType(question.questionType) &&
                        (question.options.length > 0 ? (
                          <ul className="space-y-1.5">
                            {question.options.map((o) => (
                              <li
                                key={o.id}
                                className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-sm ${
                                  o.isCorrect ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/50" : "border-border"
                                }`}
                              >
                                <span className="font-semibold text-muted-foreground">{o.label}.</span>
                                <RenderedHtml html={o.text || "<em>Empty option</em>"} className="flex-1 text-foreground dark:prose-invert" />
                                {o.isCorrect && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="Correct answer" />}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-amber-700 dark:text-amber-400">No options were extracted. Edit this question to add them.</p>
                        ))}
                      {isOptionQuestionType(question.questionType) &&
                        question.options.length > 0 &&
                        !question.options.some((o) => o.isCorrect) && (
                          <p className="text-xs text-amber-700 dark:text-amber-400">No correct answer marked yet. Edit to choose one before saving.</p>
                        )}
                    </>
                  ) : (
                    /* ── Edit mode ── */
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-semibold text-muted-foreground">Type</Label>
                          <Select value={String(question.questionType)} onValueChange={(v) => updateQuestionType(question.localId, Number(v))}>
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {QUESTION_TYPE_CHOICES.map((c) => (
                                <SelectItem key={c.value} value={String(c.value)}>
                                  {c.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        {/* Difficulty and marks are separate: picking a difficulty no longer overwrites marks. */}
                        <div className="space-y-1.5">
                          <Label className="text-[11px] font-semibold text-muted-foreground">Difficulty</Label>
                          <Select
                            value={String(question.difficultyLevel || 1)}
                            onValueChange={(v) => updateQuestion(question.localId, { difficultyLevel: Math.max(1, Math.min(4, Number(v))) })}
                          >
                            <SelectTrigger className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {[1, 2, 3, 4].map((d) => (
                                <SelectItem key={d} value={String(d)}>
                                  {DIFFICULTY_LABELS[d]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor={`marks-${question.localId}`} className="text-[11px] font-semibold text-muted-foreground">
                            Marks
                          </Label>
                          <Input
                            id={`marks-${question.localId}`}
                            type="number"
                            min={1}
                            max={100}
                            value={question.marksAllocation}
                            onChange={(e) => updateQuestion(question.localId, { marksAllocation: Number(e.target.value) })}
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor={`text-${question.localId}`} className="text-[11px] font-semibold text-muted-foreground">
                            Question text
                          </Label>
                          <span className="text-[11px] text-muted-foreground">Maths in $…$ is previewed below</span>
                        </div>
                        <Textarea
                          id={`text-${question.localId}`}
                          rows={4}
                          value={question.questionText}
                          onChange={(e) =>
                            updateQuestion(question.localId, {
                              questionText: sanitizePlainTextInput(e.target.value),
                              questionHtml: "",
                              contentParts: [],
                            })
                          }
                          placeholder="Type the question"
                        />
                        {question.questionText && (
                          <div
                            className="prose prose-sm max-w-none rounded-lg border border-chestnut/15 bg-chestnut/5 px-3 py-2 text-foreground dark:prose-invert"
                            dangerouslySetInnerHTML={{ __html: renderKatex(question.questionText) }}
                          />
                        )}
                      </div>

                      {isOptionQuestionType(question.questionType) && (
                        <fieldset className="space-y-2 rounded-lg border border-border p-3">
                          <legend className="px-1 text-[11px] font-semibold text-muted-foreground">Options · tap a letter to mark the correct answer</legend>
                          {question.options.map((option) => (
                            <div key={option.id} className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setCorrectOption(question.localId, option.id)}
                                aria-pressed={option.isCorrect}
                                aria-label={`Mark option ${option.label} as correct`}
                                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors ${
                                  option.isCorrect ? "border-emerald-500 bg-emerald-500 text-white" : "border-border text-muted-foreground hover:border-emerald-400"
                                }`}
                              >
                                {option.label}
                              </button>
                              <Input
                                value={option.text}
                                onChange={(e) => updateOption(question.localId, option.id, e.target.value)}
                                placeholder={`Option ${option.label}`}
                                aria-label={`Option ${option.label}`}
                                className="flex-1"
                              />
                              {question.questionType !== 4 && question.options.length > 2 && (
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  className="text-muted-foreground hover:text-destructive"
                                  onClick={() => removeOption(question.localId, option.id)}
                                  aria-label={`Remove option ${option.label}`}
                                >
                                  <Trash2 />
                                </Button>
                              )}
                            </div>
                          ))}
                          {question.questionType !== 4 && (
                            <Button variant="outline" size="sm" onClick={() => addOption(question.localId)}>
                              <Plus /> Add option
                            </Button>
                          )}
                        </fieldset>
                      )}
                    </div>
                  )}
                </article>
              ))
            )}
          </div>

          {/* ── Footer: save is always available; editing is optional ── */}
          {!previewLoading && editableQuestions.length > 0 && (
            <div className="space-y-2 border-t border-border px-5 py-4">
              {saveError && (
                <p role="alert" className="flex items-start gap-1.5 text-xs text-red-600 dark:text-red-400">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {saveError}
                </p>
              )}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-muted-foreground">
                    {editableQuestions.length} question{editableQuestions.length === 1 ? "" : "s"}
                  </span>
                  {isAdmin && (
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
                      <Checkbox checked={isAdminOnly} onCheckedChange={(v) => setIsAdminOnly(v === true)} />
                      Mark all as admin-only
                    </label>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {isEditMode ? (
                    <>
                      <Button variant="outline" size="sm" onClick={addQuestion} disabled={isSavingEditedQuestions}>
                        <Plus /> Add question
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setIsEditMode(false)} disabled={isSavingEditedQuestions}>
                        Done editing
                      </Button>
                    </>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => setIsEditMode(true)} disabled={isSavingEditedQuestions}>
                      <Pencil /> Edit
                    </Button>
                  )}
                  <Button size="sm" onClick={() => void handleSaveEditedQuestions()} disabled={isSavingEditedQuestions}>
                    {isSavingEditedQuestions ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
                    {isSavingEditedQuestions ? "Saving…" : `Save ${editableQuestions.length} to question bank`}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MyUploads;
