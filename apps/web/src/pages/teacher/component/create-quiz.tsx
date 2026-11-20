import PageHeader from "@/component/page-header";
import QuizBoard, { type BoardQuestionResult } from "./quiz-board";
import SelectQuestionsModal from "./select-questions-modal";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Label,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@bluethub/ui-kit";
import {
  Check,
  ImagePlus,
  Library,
  Loader2,
  Lock,
  PenTool,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  questionService,
  QuestionTypeEnum,
  type CreateOptionPayload,
  type QuestionSummaryDto,
} from "@/services/question";
import { schoolService } from "@/services/school";
import { lessonService, LessonMediaType } from "@/services/lesson";
import { useAuthContext } from "@/contexts/auth-context";
import { authService } from "@/services/auth";

// ── Types ──────────────────────────────────────────────────────────────────
type QuestionType = "Multiple Choice" | "Single Choice" | "True/False" | "Short Answer" | "Essay";

interface Option {
  key: string;
  value: string;
}

interface ApiItem {
  id: string;
  name: string;
}

interface TeacherAssignment {
  classroomId: string;
  className: string;
  subjectId: string;
  subjectName: string;
}

interface QuestionDraft {
  id: string;
  draftType: "text" | "board";
  questionType: QuestionType;
  question: string;
  options: Option[];
  correctAnswers: string[];
  difficultyLevel: number;
  imagePreview: string | null;
  imageFile: File | null;
  isSubmitting: boolean;
  isPublished: boolean;
  boardData?: BoardQuestionResult | null;
  existingQuestionId?: string;
  existingData?: QuestionSummaryDto;
  isAdminOnly?: boolean;
}

// ── Constants ─────────────────────────────────────────────────────────────
const QUESTION_TYPES: QuestionType[] = [
  "Multiple Choice",
  "Single Choice",
  "True/False",
  "Short Answer",
  "Essay",
];

const EMPTY_GUID = "00000000-0000-0000-0000-000000000000";
const ADMIN_ROLES = ["SuperAdministrator", "Administrator"];

const DIFFICULTY_META = [
  { label: "Easy", color: "text-emerald-500", fill: "#10b981" },
  { label: "Medium", color: "text-amber-400", fill: "#fbbf24" },
  { label: "Hard", color: "text-orange-500", fill: "#f97316" },
  { label: "Expert", color: "text-red-500", fill: "#ef4444" },
];

const createDraft = (): QuestionDraft => ({
  id: crypto.randomUUID(),
  draftType: "text",
  questionType: "Multiple Choice",
  question: "",
  options: [
    { key: "A", value: "" },
    { key: "B", value: "" },
    { key: "C", value: "" },
    { key: "D", value: "" },
  ],
  correctAnswers: [],
  difficultyLevel: 0,
  imagePreview: null,
  imageFile: null,
  isSubmitting: false,
  isPublished: false,
  boardData: null,
  isAdminOnly: false,
});

// ── SelectDropdown (fixed list of strings) ─────────────────────────────────
const SelectDropdown = ({
  value,
  options,
  placeholder,
  onSelect,
  className = "",
}: {
  value: string | undefined;
  options: string[];
  placeholder: string;
  onSelect: (v: string) => void;
  className?: string;
}) => (
  <Select value={value ?? ""} onValueChange={onSelect}>
    <SelectTrigger className={`w-full ${className}`}>
      <SelectValue placeholder={placeholder} />
    </SelectTrigger>
    <SelectContent>
      {options.map((opt) => (
        <SelectItem key={opt} value={opt}>
          {opt}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

// ── ApiDropdown (id/name items from the API) ───────────────────────────────
const ApiDropdown = ({
  value,
  items,
  placeholder,
  onSelect,
  loading = false,
  disabled = false,
  className = "",
}: {
  value: string | undefined;
  items: ApiItem[];
  placeholder: string;
  onSelect: (item: ApiItem) => void;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}) => (
  <Select
    value={value ?? ""}
    onValueChange={(id) => {
      const item = items.find((i) => i.id === id);
      if (item) onSelect(item);
    }}
    disabled={disabled || loading}
  >
    <SelectTrigger className={`w-full ${className}`}>
      <SelectValue placeholder={loading ? "Loading…" : items.length === 0 && !disabled ? "Nothing to choose yet" : placeholder} />
    </SelectTrigger>
    <SelectContent>
      {items.map((item) => (
        <SelectItem key={item.id} value={item.id}>
          {item.name}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

// ── Difficulty picker (backend levels 1-4) ─────────────────────────────────
const StarPicker = ({ value, onChange }: { value: number; onChange: (level: number) => void }) => (
  <div className="space-y-1.5">
    <Label className="text-[11px] font-semibold text-muted-foreground">
      Difficulty <span className="text-destructive">*</span>
    </Label>
    <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Difficulty">
      {DIFFICULTY_META.map((meta, i) => {
        const level = i + 1;
        const active = value === level;
        return (
          <button
            key={meta.label}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(level)}
            className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
              active ? "border-chestnut bg-chestnut/5 text-chestnut" : "border-border text-muted-foreground hover:border-chestnut/30"
            }`}
          >
            <span className="flex gap-0.5" aria-hidden>
              {[1, 2, 3, 4].map((n) => (
                <span key={n} className="h-2 w-1 rounded-sm" style={{ background: n <= level ? meta.fill : "var(--color-muted)" }} />
              ))}
            </span>
            {meta.label}
          </button>
        );
      })}
    </div>
  </div>
);

// ── QuestionCard ───────────────────────────────────────────────────────────
const QuestionCard = ({
  draft,
  index,
  canDelete,
  onDelete,
  onUpdate,
  isAdmin,
}: {
  draft: QuestionDraft;
  index: number;
  canDelete: boolean;
  onDelete: () => void;
  onUpdate: (updates: Partial<QuestionDraft>) => void;
  isAdmin: boolean;
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const showOptions = draft.questionType === "Multiple Choice" || draft.questionType === "Single Choice";
  const singleChoiceMode = draft.questionType === "Single Choice";
  const showTrueFalse = draft.questionType === "True/False";

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () =>
      onUpdate({ imagePreview: reader.result as string, imageFile: file });
    reader.readAsDataURL(file);
    // reset so same file can be re-picked
    e.target.value = "";
  };

  const updateOption = (key: string, val: string) =>
    onUpdate({
      options: draft.options.map((o) => (o.key === key ? { ...o, value: val } : o)),
    });

  const addOption = () => {
    const keys = ["A", "B", "C", "D", "E", "F"];
    const next = keys[draft.options.length];
    if (!next) return;
    onUpdate({ options: [...draft.options, { key: next, value: "" }] });
  };

  const removeOption = (key: string) => {
    if (draft.options.length <= 2) return;
    onUpdate({
      options: draft.options.filter((o) => o.key !== key),
      correctAnswers: draft.correctAnswers.filter((k) => k !== key),
    });
  };

  const toggleCorrectAnswer = (key: string) =>
    onUpdate({
      correctAnswers: singleChoiceMode
        ? (draft.correctAnswers.includes(key) ? [] : [key])
        : (draft.correctAnswers.includes(key)
          ? draft.correctAnswers.filter((k) => k !== key)
          : [...draft.correctAnswers, key]),
    });

  const isExisting = !!draft.existingQuestionId;
  const removeButton = (
    <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={onDelete}>
      <X /> <span className="hidden sm:inline">Remove</span>
    </Button>
  );

  return (
    <Card
      className={`gap-0 overflow-hidden py-0 ${
        isExisting
          ? "border-chestnut/25 bg-chestnut/[0.03]"
          : draft.isPublished
            ? "border-emerald-300 dark:border-emerald-800"
            : ""
      }`}
    >
      {/* Card header */}
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              isExisting
                ? "bg-chestnut text-white"
                : draft.isPublished
                  ? "bg-emerald-500 text-white"
                  : "bg-chestnut/10 text-chestnut"
            }`}
          >
            {isExisting || draft.isPublished ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">
              {isExisting ? "From the question bank" : draft.isPublished ? "Saved" : `Question ${index + 1}`}
            </h2>
            {(isExisting || draft.isPublished) && draft.question && (
              <p className="mt-0.5 max-w-md truncate text-xs text-muted-foreground">{draft.question}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isExisting && (
            <Badge variant="outline" className="gap-1">
              <Library className="h-3 w-3" /> Existing
            </Badge>
          )}
          {!isExisting && draft.isPublished && <Badge variant="success">Saved</Badge>}
          {canDelete && (isExisting || !draft.isPublished) && removeButton}
        </div>
      </div>

      {/* Card body */}
      {!draft.isPublished && (
        <div className="space-y-5 p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-[13rem_minmax(0,1fr)]">
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold text-muted-foreground">Question type</Label>
              <SelectDropdown
                value={draft.questionType}
                options={QUESTION_TYPES}
                placeholder="Choose a type"
                onSelect={(v) => onUpdate({ questionType: v as QuestionType, correctAnswers: [] })}
              />
            </div>
            <StarPicker value={draft.difficultyLevel} onChange={(level) => onUpdate({ difficultyLevel: level })} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`q-${draft.id}`} className="text-[11px] font-semibold text-muted-foreground">
              Question <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id={`q-${draft.id}`}
              value={draft.question}
              onChange={(e) => onUpdate({ question: e.target.value })}
              placeholder="Type the question, or attach an image of it below"
              rows={3}
            />
          </div>

          {/* Image (optional) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-[11px] font-semibold text-muted-foreground">
                Image <span className="font-normal">· optional</span>
              </Label>
              {draft.imagePreview && (
                <button
                  type="button"
                  onClick={() => onUpdate({ imagePreview: null, imageFile: null })}
                  className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-destructive"
                >
                  <X className="h-3 w-3" /> Remove image
                </button>
              )}
            </div>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
            {draft.imagePreview ? (
              <div className="flex h-52 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted/40 p-2">
                <img src={draft.imagePreview} alt="Question attachment" className="max-h-full max-w-full object-contain" />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-chestnut/25 px-4 py-4 text-sm font-medium text-muted-foreground transition-colors hover:border-chestnut/50 hover:bg-chestnut/[0.03] hover:text-chestnut"
              >
                <ImagePlus className="h-4 w-4" /> Attach an image (PNG, JPG or GIF, up to 10MB)
              </button>
            )}
          </div>

          {/* Options */}
          {showOptions && (
            <fieldset className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <legend className="text-[11px] font-semibold text-muted-foreground">Options</legend>
                <span className="text-[11px] text-muted-foreground">
                  {singleChoiceMode ? "Tick the one correct answer" : "Tick every correct answer"}
                </span>
              </div>
              {draft.options.map((opt) => {
                const isCorrect = draft.correctAnswers.includes(opt.key);
                return (
                  <div
                    key={opt.key}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1 transition-colors ${
                      isCorrect ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/50" : "border-border"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleCorrectAnswer(opt.key)}
                      aria-pressed={isCorrect}
                      aria-label={`Mark option ${opt.key} as correct`}
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold transition-colors ${
                        isCorrect ? "border-emerald-500 bg-emerald-500 text-white" : "border-border text-muted-foreground hover:border-emerald-400"
                      }`}
                    >
                      {isCorrect ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : opt.key}
                    </button>
                    <Input
                      value={opt.value}
                      onChange={(e) => updateOption(opt.key, e.target.value)}
                      placeholder={`Option ${opt.key}`}
                      aria-label={`Option ${opt.key}`}
                      className="flex-1 border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent"
                    />
                    {draft.options.length > 2 && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => removeOption(opt.key)}
                        aria-label={`Remove option ${opt.key}`}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </div>
                );
              })}
              {draft.options.length < 6 && (
                <Button variant="ghost" size="sm" className="text-chestnut" onClick={addOption}>
                  <Plus /> Add option
                </Button>
              )}
            </fieldset>
          )}

          {/* True / False */}
          {showTrueFalse && (
            <div className="space-y-1.5">
              <Label className="text-[11px] font-semibold text-muted-foreground">
                Correct answer <span className="text-destructive">*</span>
              </Label>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Correct answer">
                {["True", "False"].map((opt) => {
                  const isCorrect = draft.correctAnswers.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={isCorrect}
                      onClick={() => onUpdate({ correctAnswers: [opt] })}
                      className={`flex items-center justify-center gap-2 rounded-lg border py-2.5 text-sm font-semibold transition-colors ${
                        isCorrect
                          ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400"
                          : "border-border text-muted-foreground hover:border-chestnut/30"
                      }`}
                    >
                      {isCorrect && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Admin-only tier — visible only to Administrator/SuperAdministrator.
              Teachers never see this control; the server also enforces the
              same rule independently, so this is purely UI gating. */}
          {isAdmin && (
            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
              <Checkbox checked={!!draft.isAdminOnly} onCheckedChange={(v) => onUpdate({ isAdminOnly: v === true })} className="mt-0.5" />
              <span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5" /> Admin-only question
                </span>
                <span className="block text-[11px] text-muted-foreground">Hidden from teachers in the question bank.</span>
              </span>
            </label>
          )}
        </div>
      )}
    </Card>
  );
};

// ── BoardDraftCard ─────────────────────────────────────────────────────────
const BoardDraftCard = ({
  draft,
  index,
  canDelete,
  onDelete,
  onBoardSaved,
  isSubmitting,
}: {
  draft: QuestionDraft;
  index: number;
  canDelete: boolean;
  onDelete: () => void;
  onBoardSaved: (result: BoardQuestionResult) => void;
  isSubmitting: boolean;
}) => {
  const isReady = !!draft.boardData && !draft.isPublished;
  return (
    <Card
      className={`gap-0 overflow-hidden py-0 ${
        draft.isPublished ? "border-emerald-300 dark:border-emerald-800" : isReady ? "border-amber-300 dark:border-amber-800" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
              draft.isPublished ? "bg-emerald-500 text-white" : isReady ? "bg-amber-500 text-white" : "bg-chestnut/10 text-chestnut"
            }`}
          >
            {draft.isPublished || isReady ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : <PenTool className="h-3.5 w-3.5" />}
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">
              {draft.isPublished ? "Board question saved" : isReady ? "Board question ready" : `Board question ${index + 1}`}
            </h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {isReady
                ? "It will be saved with your other questions."
                : !draft.isPublished
                  ? "Draw the question, set its options, then add it to the list."
                  : ""}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {draft.isPublished && <Badge variant="success">Saved</Badge>}
          {isReady && <Badge variant="warning">Ready</Badge>}
          {!draft.isPublished && canDelete && (
            <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive" onClick={onDelete}>
              <X /> <span className="hidden sm:inline">Remove</span>
            </Button>
          )}
        </div>
      </div>

      {!draft.isPublished && (
        <div className="p-2 sm:p-5">
          <QuizBoard onCancel={onDelete} onSaved={onBoardSaved} isSubmitting={isSubmitting} />
        </div>
      )}
    </Card>
  );
};

// ── Main Component ─────────────────────────────────────────────────────────
const CreateQuizQuestion = () => {
  const [searchParams] = useSearchParams();
  const { user } = useAuthContext();
  const navigate = useNavigate();
  const isAdmin = ADMIN_ROLES.includes(user?.roleName ?? "");
  const outlet = useOutletContext<{ openMobileNav?: () => void } | undefined>();

  // ── Multi-draft state ───────────────────────────────────────────────────
  const [drafts, setDrafts] = useState<QuestionDraft[]>([createDraft()]);
  const [isPublishingAll, setIsPublishingAll] = useState(false);
  const [publishProgress, setPublishProgress] = useState<{ done: number; total: number } | null>(null);
  const [boardSubmitting] = useState(false);
  const [selectModalOpen, setSelectModalOpen] = useState(false);

  // ── Admin context state ─────────────────────────────────────────────────
  const [classrooms, setClassrooms] = useState<ApiItem[]>([]);
  const [subjects, setSubjects] = useState<ApiItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>();
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>();
  const [topics, setTopics] = useState<ApiItem[]>([]);
  const [subtopics, setSubtopics] = useState<ApiItem[]>([]);
  const [topicsData, setTopicsData] = useState<any[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<string>();
  const [selectedSubTopicId, setSelectedSubTopicId] = useState<string>();
  // Former admin free-text fallbacks (no longer shown: a typed name was sent as the sub-topic id).
  const [adminTopic] = useState("");
  const [adminTopicId] = useState("");
  const [adminSubTopic] = useState("");
  const [classroomsLoading, setClassroomsLoading] = useState(false);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [subtopicsLoading, setSubtopicsLoading] = useState(false);
  const [teacherAssignments, setTeacherAssignments] = useState<TeacherAssignment[]>([]);

  // ── URL params (teacher flow) ───────────────────────────────────────────
  const classIdParam = searchParams.get("classroomId") ?? "";
  const subjectIdParam = searchParams.get("subjectId") ?? "";
  const topicIdParam = searchParams.get("topicId") ?? "";
  const topicParam = searchParams.get("topic") ?? "";
  const subTopicParam = searchParams.get("subTopic") ?? EMPTY_GUID;
  const boardSessionId = searchParams.get("boardSessionId") ?? "";
  const scanSessionId = searchParams.get("scanSessionId") ?? "";

  const selectedTopicName = topics.find((t) => t.id === selectedTopicId)?.name;

  const effectiveSubjectId = selectedSubjectId ?? "";
  const effectiveTopicId = selectedTopicId ?? (isAdmin ? adminTopicId || null : topicIdParam || null);
  const effectiveTopic = selectedTopicName ?? (isAdmin ? adminTopic : topicParam);
  const resolvedTopicName =
    (effectiveTopic ||
      selectedTopicName ||
      topics.find((t) => t.id === effectiveTopicId)?.name ||
      topicParam ||
      adminTopic ||
      "")
      .trim();
  const effectiveSubTopic = selectedSubTopicId ?? (isAdmin ? adminSubTopic || EMPTY_GUID : subTopicParam);
  const hasSubTopicContext = !!effectiveSubTopic && effectiveSubTopic !== EMPTY_GUID;

  // ── Load teacher assignment pairs (non-admin flow) ──────────────────────
  useEffect(() => {
    if (isAdmin || !user?.id) return;

    setClassroomsLoading(true);
    setSubjectsLoading(true);

    authService
      .getUserById(user.id)
      .then((res) => {
        const roleData = (res.data as any)?.data?.roleData;
        const roleClassrooms: any[] = roleData?.classrooms ?? [];

        const pairs: TeacherAssignment[] = [];
        const uniqueClassrooms = new Map<string, ApiItem>();

        for (const [index, c] of roleClassrooms.entries()) {
          if (!c?.classroomId) continue;
          const classroomName = String(c.className ?? `Classroom ${index + 1}`);
          uniqueClassrooms.set(c.classroomId, { id: c.classroomId, name: classroomName });

          for (const s of c.subjects ?? []) {
            if (!s?.subjectId || !s?.subjectName) continue;
            pairs.push({
              classroomId: c.classroomId,
              className: classroomName,
              subjectId: s.subjectId,
              subjectName: s.subjectName,
            });
          }
        }

        setTeacherAssignments(pairs);
        setClassrooms(Array.from(uniqueClassrooms.values()));

        // Default class and subject from query params if available, else first assigned
        const classForSubject = subjectIdParam
          ? pairs.find((p) => p.subjectId === subjectIdParam)
          : undefined;

        const initialClassId = classIdParam || classForSubject?.classroomId || pairs[0]?.classroomId;
        const initialSubjectId =
          subjectIdParam ||
          pairs.find((p) => p.classroomId === initialClassId && p.subjectId === subjectIdParam)?.subjectId ||
          pairs.find((p) => p.classroomId === initialClassId)?.subjectId ||
          pairs[0]?.subjectId;

        if (initialClassId) setSelectedClassId(initialClassId);
        if (initialSubjectId) setSelectedSubjectId(initialSubjectId);
      })
      .catch(() => toast.error("Failed to load your class/subject assignments"))
      .finally(() => {
        setClassroomsLoading(false);
        setSubjectsLoading(false);
      });
  }, [isAdmin, user?.id, classIdParam, subjectIdParam]);

  // ── Fetch classrooms for admin ──────────────────────────────────────────
  useEffect(() => {
    if (!isAdmin) return;
    setClassroomsLoading(true);
    schoolService
      .getAllClassRooms()
      .then((res) => {
        const payload = (res.data as any)?.data;
        const raw: any[] = Array.isArray(payload) ? payload : (payload?.classrooms ?? payload?.Classrooms ?? []);
        const nextClassrooms = raw
          .map((c) => ({ id: String(c.id ?? c.Id), name: String(c.name ?? c.Name ?? c.className ?? "") }))
          .filter((c) => c.id);
        setClassrooms(nextClassrooms);

        if (classIdParam && nextClassrooms.some((c) => c.id === classIdParam)) {
          setSelectedClassId(classIdParam);
        }
      })
      .catch(() => toast.error("Failed to load classrooms"))
      .finally(() => setClassroomsLoading(false));
  }, [isAdmin, classIdParam]);

  // ── Fetch subjects when class changes ───────────────────────────────────
  useEffect(() => {
    if (!isAdmin || !selectedClassId) return;
    setSelectedSubjectId(undefined);
    setSubjects([]);
    setSubjectsLoading(true);
    schoolService
      .getSubjectsByClassroomId(selectedClassId)
      .then((res) => {
        const data = (res.data as any)?.data;
        const flat = [...(data?.majorSubjects ?? []), ...(data?.minorSubjects ?? [])];
        const nextSubjects = flat.map((s: any) => ({
          id: String(s.subjectId ?? s.id),
          name: String(s.subjectName ?? s.subject ?? s.name),
        }));
        setSubjects(nextSubjects);

        if (subjectIdParam && nextSubjects.some((s) => s.id === subjectIdParam)) {
          setSelectedSubjectId(subjectIdParam);
        } else if (nextSubjects[0]) {
          setSelectedSubjectId(nextSubjects[0].id);
        }
      })
      .catch(() => toast.error("Failed to load subjects"))
      .finally(() => setSubjectsLoading(false));
  }, [isAdmin, selectedClassId, subjectIdParam]);

  // ── Fetch topics when subject changes ───────────────────────────────────
  useEffect(() => {
    if (!selectedSubjectId || !selectedClassId) {
      setTopics([]);
      setSubtopics([]);
      setTopicsData([]);
      setSelectedTopicId(undefined);
      setSelectedSubTopicId(undefined);
      return;
    }

    setSelectedTopicId(undefined);
    setSelectedSubTopicId(undefined);
    setSubtopics([]);
    setTopicsData([]);
    setTopicsLoading(true);

    schoolService
      .getSubjectCurriculum(selectedSubjectId, selectedClassId)
      .then((res) => {
        const raw = (res.data as any)?.data ?? (res.data as any)?.Data ?? {};
        const rawTopics: any[] = raw.Topics ?? raw.topics ?? [];
        const nextTopics: ApiItem[] = rawTopics.map((t: any) => ({
          id: String(t.Id ?? t.id ?? t.topicId),
          name: String(t.Name ?? t.name ?? t.topicName ?? ""),
        }));

        setTopicsData(rawTopics);
        setTopics(nextTopics);

        if (topicIdParam && nextTopics.some((t) => t.id === topicIdParam)) {
          setSelectedTopicId(topicIdParam);
        } else if (nextTopics.length === 1) {
          setSelectedTopicId(nextTopics[0].id);
        }
      })
      .catch(() => toast.error("Failed to load topics"))
      .finally(() => setTopicsLoading(false));
  }, [selectedSubjectId, topicIdParam]);

  // ── Populate subtopics from selected topic (submit-lesson pattern) ──────
  useEffect(() => {
    if (!selectedTopicId) {
      setSubtopics([]);
      setSelectedSubTopicId(undefined);
      return;
    }

    setSelectedSubTopicId(undefined);
    setSubtopicsLoading(true);

    const matchedTopic = topicsData.find(
      (t: any) => String(t.Id ?? t.id ?? t.topicId) === selectedTopicId,
    );
    const nextSubtopics: ApiItem[] = (matchedTopic?.SubTopics ?? matchedTopic?.subTopics ?? []).map((s: any) => ({
      id: String(s.Id ?? s.id ?? s.subTopicId),
      name: String(s.Name ?? s.name ?? s.subTopicName ?? ""),
    }));

    setSubtopics(nextSubtopics);
    if (subTopicParam && nextSubtopics.some((s) => s.id === subTopicParam)) {
      setSelectedSubTopicId(subTopicParam);
    } else if (nextSubtopics.length === 1) {
      setSelectedSubTopicId(nextSubtopics[0].id);
    }
    setSubtopicsLoading(false);
  }, [selectedTopicId, subTopicParam, topicsData]);

  // ── Filter subjects by selected class for teacher flow ──────────────────
  useEffect(() => {
    if (isAdmin || !selectedClassId) return;

    const classSubjects = teacherAssignments
      .filter((a) => a.classroomId === selectedClassId)
      .reduce<ApiItem[]>((acc, a) => {
        if (!acc.some((x) => x.id === a.subjectId)) {
          acc.push({ id: a.subjectId, name: a.subjectName });
        }
        return acc;
      }, []);

    setSubjects(classSubjects);

    if (!classSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(classSubjects[0]?.id);
    }
  }, [isAdmin, selectedClassId, teacherAssignments, selectedSubjectId]);

  // ── Draft helpers ───────────────────────────────────────────────────────
  const updateDraft = (id: string, updates: Partial<QuestionDraft>) =>
    setDrafts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...updates } : d))
    );

  const addDraft = () => setDrafts((prev) => [...prev, createDraft()]);

  const addBoardDraft = () =>
    setDrafts((prev) => [...prev, { ...createDraft(), id: crypto.randomUUID(), draftType: "board" }]);

  const deleteDraft = (id: string) =>
    setDrafts((prev) => {
      const next = prev.filter((d) => d.id !== id);
      return next.length > 0 ? next : [createDraft()];
    });

  const handleSelectExistingQuestions = (selected: QuestionSummaryDto[]) => {
    const newDrafts: QuestionDraft[] = selected.map((q) => ({
      id: crypto.randomUUID(),
      draftType: "text" as const,
      questionType: q.questionTypeName as QuestionType ?? "Multiple Choice",
      question: q.title || "",
      options: [],
      correctAnswers: [],
      difficultyLevel: q.difficultyLevel,
      imagePreview: null,
      imageFile: null,
      isSubmitting: false,
      isPublished: true,
      boardData: null,
      existingQuestionId: q.id,
      existingData: q,
    }));
    setDrafts((prev) => [...prev, ...newDrafts]);
    toast.success(`${selected.length} existing question${selected.length !== 1 ? "s" : ""} added.`);
  };

  // ── Finalize: store board data from QuizBoard (triggered by "Add to Question List") ──
  const handleBoardDraftSaved = (draftId: string, result?: BoardQuestionResult) => {
    const draft = drafts.find((d) => d.id === draftId);
    const data = result ?? draft?.boardData;
    if (!data) {
      toast.error("Board question data not found. Save the board first.");
      return;
    }
    updateDraft(draftId, { boardData: data });
    toast.success("Board question ready — it will be published with your other questions.");
  };
  // ── Helpers shared by publish flow ─────────────────────────────────────
  const toQuestionTypeEnum = (qt: QuestionType): number => {
    switch (qt) {
      case "Multiple Choice": return QuestionTypeEnum.MultipleChoice;
      case "Single Choice": return QuestionTypeEnum.MultipleChoice;
      case "True/False": return QuestionTypeEnum.TrueOrFalse;
      case "Short Answer": return QuestionTypeEnum.ShortAnswer;
      case "Essay": return QuestionTypeEnum.Essay;
      default: return QuestionTypeEnum.ShortAnswer;
    }
  };

  const buildOptionsPayload = (draft: QuestionDraft): CreateOptionPayload[] => {
    if (draft.questionType === "True/False") {
      return [
        { optionLabel: "A", optionText: "True", isCorrect: draft.correctAnswers.includes("True"), orderIndex: 1 },
        { optionLabel: "B", optionText: "False", isCorrect: draft.correctAnswers.includes("False"), orderIndex: 2 },
      ];
    }
    if (draft.questionType !== "Multiple Choice" && draft.questionType !== "Single Choice") return [];
    return draft.options.map((opt, idx) => ({
      optionLabel: opt.key,
      optionText: opt.value.trim(),
      isCorrect: draft.correctAnswers.includes(opt.key),
      orderIndex: idx + 1,
    }));
  };

  const buildCorrectAnswer = (draft: QuestionDraft): string | null => {
    if (draft.questionType === "True/False") {
      return draft.correctAnswers[0] ?? null; // "True" or "False"
    }
    if (draft.questionType === "Single Choice" && draft.correctAnswers.length === 1) {
      const key = draft.correctAnswers[0];
      const option = draft.options.find((o) => o.key === key);
      return option?.value?.trim() || key || null;
    }
    return null;
  };

  const validateDraft = (draft: QuestionDraft, num: number): string | null => {
    if (!draft.question.trim() && !draft.imagePreview)
      return `Question ${num}: Add a question or upload an image.`;
    const filledOptions = draft.options.filter((o) => o.value.trim());
    if (filledOptions.length > 0 && draft.correctAnswers.length === 0 && draft.questionType !== "True/False")
      return `Question ${num}: Tick at least one correct answer.`;
    if (draft.questionType === "Single Choice" && draft.correctAnswers.length > 1)
      return `Question ${num}: Single Choice allows only one correct answer.`;
    if (draft.questionType === "True/False" && draft.correctAnswers.length === 0)
      return `Question ${num}: Select True or False.`;
    if (draft.difficultyLevel === 0)
      return `Question ${num}: Select a difficulty level.`;
    return null;
  };

  // ── Cloudinary image upload ─────────────────────────────────────────────
  const uploadImage = async (file: File): Promise<string> => {
    const { data } = await lessonService.getUploadSignature(LessonMediaType.Image);
    const sig = data.data;
    const form = new FormData();
    form.append("file", file);
    form.append("api_key", sig.apiKey);
    form.append("timestamp", String(sig.timestamp));
    form.append("signature", sig.signature);
    form.append("folder", sig.folder);
    if (sig.uploadPreset) form.append("upload_preset", sig.uploadPreset);
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${sig.cloudName}/${sig.resourceType}/upload`,
      { method: "POST", body: form }
    );
    if (!res.ok) throw new Error("Image upload failed");
    const json = await res.json();
    return json.secure_url as string;
  };

  // ── Publish all unpublished drafts at once ──────────────────────────────
  const handlePublishAll = async () => {
    try {
      // ── Pre-flight validation ───────────────────────────────────────────────
      const errs: string[] = [];
      if (!selectedClassId) errs.push("Select a Class.");
      if (!effectiveSubjectId) errs.push("Select a Subject.");
      if (!hasSubTopicContext) errs.push("Select a Sub-topic.");
      if (!resolvedTopicName) errs.push("Select a Topic.");

      const pending = drafts.filter((d) => !d.isPublished);
      if (pending.length === 0) errs.push("No questions to publish.");

      const boardUnfinalized: number[] = [];
      for (const draft of pending) {
        if (draft.draftType === "text") {
          const err = validateDraft(draft, drafts.indexOf(draft) + 1);
          if (err) errs.push(err);
        } else if (draft.draftType === "board" && !draft.boardData) {
          boardUnfinalized.push(drafts.indexOf(draft) + 1);
        }
      }
      if (boardUnfinalized.length > 0) {
        errs.push(
          `Board question(s) Q${boardUnfinalized.join(", Q")} must be finalised via "Add to Question List".`
        );
      }

      if (errs.length > 0) {
        errs.forEach((e) => toast.error(e));
        return;
      }

      // ── Upload images first (text drafts only) ──────────────────────────────
      setIsPublishingAll(true);
      setPublishProgress({ done: 0, total: pending.length });

      const imageUrls: Record<string, string | null> = {};
      for (let i = 0; i < pending.length; i++) {
        const draft = pending[i];
        if (draft.draftType === "text" && draft.imageFile) {
          try {
            imageUrls[draft.id] = await uploadImage(draft.imageFile);
          } catch {
            imageUrls[draft.id] = null;
            toast.error(`Q${i + 1}: Image upload failed — question will be created without image.`);
          }
        }
      }

      // ── Build batch payloads ────────────────────────────────────────────────
      const payloads = pending.map((draft) => {
        if (draft.draftType === "board") {
          const data = draft.boardData!;
          return {
            clientId: draft.id,
            originDevice: "web",
            createdAtDevice: new Date().toISOString(),
            subjectId: effectiveSubjectId,
            topicId: effectiveTopicId,
            topic: resolvedTopicName,
            subTopic: effectiveSubTopic,
            title: data.questionText || "Board Question",
            textContent: data.questionText || "",
            questionType: data.questionType ?? QuestionTypeEnum.ImageBased,
            difficultyLevel: data.difficultyLevel,
            marksAllocation: 1,
            correctAnswer: data.options.find((o) => o.isCorrect)?.optionText ?? null,
            options: data.options,
            snapshotUrl: data.imageUrl ?? null,
            snapshotPublicId: null,
            imageUrl: data.imageUrl,
            imagePublicId: null,
            boardSessionId: data.boardSessionId,
            scanSessionId: scanSessionId || null,
            isScanned: false,
            extractedQuestionIndex: null,
            aiConfidenceScore: null,
            classroomId: selectedClassId,
            isAdminOnly: draft.isAdminOnly ?? false,
          };
        }

        return {
          clientId: draft.id,
          originDevice: "web",
          createdAtDevice: new Date().toISOString(),
          subjectId: effectiveSubjectId,
          topicId: effectiveTopicId,
          topic: resolvedTopicName,
          subTopic: effectiveSubTopic,
          title: draft.question.trim() || "Image Question",
          textContent: draft.question.trim(),
          questionType: draft.imagePreview
            ? QuestionTypeEnum.ImageBased
            : toQuestionTypeEnum(draft.questionType),
          difficultyLevel: draft.difficultyLevel,
          marksAllocation: 1,
          correctAnswer: buildCorrectAnswer(draft),
          options: buildOptionsPayload(draft),
          boardSessionId: boardSessionId || null,
          snapshotUrl: null,
          snapshotPublicId: null,
          scanSessionId: scanSessionId || null,
          isScanned: !!scanSessionId,
          extractedQuestionIndex: null,
          aiConfidenceScore: null,
          classroomId: selectedClassId,
          imageUrl: imageUrls[draft.id] ?? null,
          imagePublicId: null,
          isAdminOnly: draft.isAdminOnly ?? false,
        };
      });

      // ── Single batch API call ───────────────────────────────────────────────
      const res = await questionService.createQuestionsBatch(payloads as any[]);
      const batchData = (res.data as any)?.data;
      const results: any[] = batchData?.results ?? [];

      // Collect explicitly failed clientIds from the response
      const failedClientIds = new Set<string>();
      for (const r of results) {
        if (!r.success) {
          failedClientIds.add(r.clientId);
        }
      }

      let successfulSaves = 0;
      const failedQuestionNumbers: number[] = [];

      // Treat every draft that is NOT in the failed set as successful
      for (let i = 0; i < pending.length; i++) {
        const draft = pending[i];
        if (!failedClientIds.has(draft.id)) {
          updateDraft(draft.id, { isPublished: true });
          successfulSaves++;
          const result = results.find((r: any) => r.clientId === draft.id);
          if (result?.isDuplicate) {
            toast.success(`Q${i + 1}: already existed on server (linked).`);
          }
        } else {
          failedQuestionNumbers.push(i + 1);
          const result = results.find((r: any) => r.clientId === draft.id);
          toast.error(`Q${i + 1}: ${result?.message || "Failed to save"}`);
        }
        setPublishProgress({ done: i + 1, total: pending.length });
      }

      setIsPublishingAll(false);
      setPublishProgress(null);

      const failedCount = failedQuestionNumbers.length;

      if (successfulSaves > 0) {
        setDrafts((prev) => {
          const remaining = prev.filter((d) => !d.isPublished);
          return remaining.length > 0 ? remaining : [createDraft()];
        });
      }

      if (successfulSaves > 0 && failedCount === 0) {
        toast.success("Questions created successfully");
      } else if (successfulSaves > 0 && failedCount > 0) {
        toast.success(`${successfulSaves} question${successfulSaves !== 1 ? "s" : ""} saved successfully.`);
        const failedList = failedQuestionNumbers.length > 0
          ? ` (Q${failedQuestionNumbers.join(", Q")})`
          : "";
        toast.error(
          `${failedCount} question${failedCount !== 1 ? "s were" : " was"} not saved successfully${failedList}.`,
        );
      } else {
        toast.error("No question was saved successfully. Please fix and retry.");
      }
    } catch (err: any) {
      toast.error(`Unexpected error: ${err?.message || "Failed to publish"}`);
      setIsPublishingAll(false);
      setPublishProgress(null);
    }
  };

  // ── Derived label ───────────────────────────────────────────────────────
  const selectedSubjectName = subjects.find((s) => s.id === selectedSubjectId)?.name;
  const selectedClassName = classrooms.find((c) => c.id === selectedClassId)?.name;
  const contextLabel =
    selectedSubjectName
      ? `${selectedClassName ? `${selectedClassName} — ` : ""}${selectedSubjectName}${adminTopic ? `: ${adminTopic}` : ""}`
      : topicParam || "Create Quiz Question";

  const unpublishedCount = drafts.filter((d) => !d.isPublished).length;
  const unpublishedBoardCount = drafts.filter((d) => !d.isPublished && d.draftType === "board").length;

  // ── Render ───────────────────────────────────────────────────────────────
  const readiness = [
    !selectedClassId && "class",
    !effectiveSubjectId && "subject",
    !resolvedTopicName && "topic",
    !hasSubTopicContext && "sub-topic",
  ].filter(Boolean) as string[];
  const bankPath = isAdmin ? "/admin/assessment/question-bank" : "/teacher/assessment/questionlist";

  return (
    <>
      <div className="font-poppins">
        <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
          <PageHeader
            title="Create questions"
            description={contextLabel === "Create Quiz Question" ? "Write questions and save them to the question bank." : contextLabel}
            icon={Plus}
            onMenu={outlet?.openMobileNav}
            onBack={() => navigate(-1)}
            actions={
              <Button asChild variant="outline" size="sm" className="hidden border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white sm:inline-flex">
                <Link to={bankPath}>
                  <Library /> Question bank
                </Link>
              </Button>
            }
          />

          <div className="mx-auto max-w-4xl space-y-5 p-4 sm:p-6">
            {/* ── Where the questions go ── */}
            <Card className="gap-4 p-4 sm:p-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Where these questions belong</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">Every question below is saved to this class, subject and topic.</p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-semibold text-muted-foreground">
                    Class <span className="text-destructive">*</span>
                  </Label>
                  <ApiDropdown value={selectedClassId} items={classrooms} placeholder="Choose a class" onSelect={(item) => setSelectedClassId(item.id)} loading={classroomsLoading} />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-semibold text-muted-foreground">
                    Subject <span className="text-destructive">*</span>
                  </Label>
                  <ApiDropdown
                    value={selectedSubjectId}
                    items={subjects}
                    placeholder={selectedClassId ? "Choose a subject" : "Choose a class first"}
                    onSelect={(item) => setSelectedSubjectId(item.id)}
                    loading={subjectsLoading}
                    disabled={!selectedClassId}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-semibold text-muted-foreground">
                    Topic <span className="text-destructive">*</span>
                  </Label>
                  <ApiDropdown
                    value={selectedTopicId}
                    items={topics}
                    placeholder={selectedSubjectId ? "Choose a topic" : "Choose a subject first"}
                    onSelect={(item) => setSelectedTopicId(item.id)}
                    loading={topicsLoading}
                    disabled={!selectedSubjectId}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-semibold text-muted-foreground">
                    Sub-topic <span className="text-destructive">*</span>
                  </Label>
                  <ApiDropdown
                    value={selectedSubTopicId}
                    items={subtopics}
                    placeholder={selectedTopicId ? "Choose a sub-topic" : "Choose a topic first"}
                    onSelect={(item) => setSelectedSubTopicId(item.id)}
                    loading={subtopicsLoading}
                    disabled={!selectedTopicId}
                  />
                </div>
              </div>
            </Card>

            {/* ── Draft list ── */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {unpublishedCount} question{unpublishedCount === 1 ? "" : "s"} to save
                {unpublishedBoardCount > 0 && ` · ${unpublishedBoardCount} board question${unpublishedBoardCount === 1 ? "" : "s"}`}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setSelectModalOpen(true)}>
                  <Library /> Add from bank
                </Button>
                <Button variant="outline" size="sm" onClick={addBoardDraft}>
                  <PenTool /> Add board question
                </Button>
              </div>
            </div>

            {drafts.map((draft, index) =>
              draft.draftType === "board" ? (
                <BoardDraftCard
                  key={draft.id}
                  draft={draft}
                  index={index}
                  canDelete={drafts.length > 1}
                  onDelete={() => deleteDraft(draft.id)}
                  onBoardSaved={(result) => void handleBoardDraftSaved(draft.id, result)}
                  isSubmitting={boardSubmitting}
                />
              ) : (
                <QuestionCard
                  key={draft.id}
                  draft={draft}
                  index={index}
                  canDelete={drafts.length > 1}
                  onDelete={() => deleteDraft(draft.id)}
                  onUpdate={(updates) => updateDraft(draft.id, updates)}
                  isAdmin={isAdmin}
                />
              )
            )}

            <button
              type="button"
              onClick={addDraft}
              disabled={isPublishingAll}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-chestnut/25 py-4 text-sm font-semibold text-chestnut transition-colors hover:border-chestnut/50 hover:bg-chestnut/[0.03] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" /> Add another question
            </button>

            {/* ── Save all ── */}
            {unpublishedCount > 0 && (
              <Card className="flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground" aria-live="polite">
                  {publishProgress
                    ? `Saving ${publishProgress.done} of ${publishProgress.total}…`
                    : readiness.length > 0
                      ? `Choose the ${readiness.join(", ")} above before saving.`
                      : `${unpublishedCount} question${unpublishedCount === 1 ? "" : "s"} will be saved to the question bank.`}
                </p>
                <Button onClick={handlePublishAll} disabled={isPublishingAll} className="w-full sm:w-auto">
                  {isPublishingAll ? <Loader2 className="animate-spin" /> : <Check />}
                  {isPublishingAll
                    ? `Saving ${publishProgress?.done ?? 0}/${publishProgress?.total ?? unpublishedCount}…`
                    : `Save ${unpublishedCount} question${unpublishedCount === 1 ? "" : "s"}`}
                </Button>
              </Card>
            )}
          </div>
        </div>
      </div>

      <SelectQuestionsModal
        open={selectModalOpen}
        onClose={() => setSelectModalOpen(false)}
        onSelect={handleSelectExistingQuestions}
        classroomId={selectedClassId}
        subjectId={effectiveSubjectId}
        subTopicId={effectiveSubTopic}
      />
    </>
  );
};

export default CreateQuizQuestion;

