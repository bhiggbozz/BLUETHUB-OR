import { useCallback, useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { motion } from "framer-motion";
import { v4 as uuidv4 } from "uuid";
import {
  Check,
  ChevronDown,
  AlertCircle,
  CheckCircle2,
  GripVertical,
  Loader2,
  Upload,
  X,
  FileVideo,
  FileAudio,
  FileImage,
  File as FileIcon,
  RefreshCw,
  Info,
  Save,
  RotateCcw,
  Layers,
  FolderOpen,
  Clock,
  Timer,
  Sparkles,
  CalendarIcon,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  ListChecks,
  PenLine,
} from "lucide-react";
import {
  Label,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Calendar,
  Popover,
  PopoverTrigger,
  PopoverContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@bluethub/ui-kit";
import { cn } from "@/lib/utils";
import {
  lessonService,
  resolveMediaType,
  type CloudinarySignature,
  type SupabaseUploadToken,
  type MediaFilePayload,
  type DraftLessonPayload,
  type SubmitLessonPayload,
} from "@/services/lesson";
import { schoolService } from "@/services/school";
import { isTeacherRoleData, useAuthContext } from "@/contexts/auth-context";
import { localData } from "@/utils";
import { runConcurrent, uploadToCloudinary, uploadToSupabase } from "@/utils/media-upload-helpers";
import toast from "react-hot-toast";
import {
  imageGenerationService,
  AI_IMAGE_FEATURE_KEY,
  type GeneratedLessonImage,
  type GenerationStatusResponse,
} from "@/services/image-generation";
import { TeacherMobileHeader } from "@/layouts/teacher/shell/top-bar";

// ── Constants ────────────────────────────────────────────────────────────────

const UPLOAD_CONCURRENCY = 2;

interface SubjectItem {
  subjectId: string;
  subjectName: string;
  classroomId: string;
}

// ── Types ─────────────────────────────────────────────────────────────────────

type UploadStatus = "idle" | "uploading" | "done" | "error";

interface UploadFile {
  uid: string;
  file?: File;
  displayName: string;
  displaySize: number;
  displayMimeType: string;
  status: UploadStatus;
  progress: number;
  result?: MediaFilePayload;
  error?: string;
}


interface DraftFile {
  uid: string;
  name: string;
  size: number;
  mimeType: string;
  result: MediaFilePayload;
}

interface LessonDraft {
  savedAt: string;
  classroomId: string;
  classroomLabel: string;
  subjectId: string;
  subjectLabel: string;
  topicId: string;
  topicLabel: string;
  subTopicId: string;
  subTopicValue: string;
  aim: string;
  description: string;
  scheduledDate: string;
  scheduledTime: string;
  durationMinutes: string;
  uploadedFiles: DraftFile[];
}

const draftKey = (userId: string) => `lesson_draft_${userId}`;

function relativeTime(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function toLocalDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeDateInput(value: string): string {
  if (!value) return "";
  return value.includes("T") ? value.split("T")[0] : value;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const extractLabel = (item: object | undefined): string => {
  if (!item) return "";
  const value = item as Record<string, unknown>;
  return String(
    value.name ?? value.subjectName ?? value.subject ?? value.className ??
    value.topicName ?? value.subTopicName ?? value.title ?? ""
  );
};

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
};

function getFileIcon(mimeType: string) {
  if (mimeType.startsWith("video/"))
    return <FileVideo className="w-5 h-5 text-violet-500" />;
  if (mimeType.startsWith("audio/"))
    return <FileAudio className="w-5 h-5 text-blue-500" />;
  if (mimeType.startsWith("image/"))
    return <FileImage className="w-5 h-5 text-emerald-500" />;
  if (mimeType === "application/pdf")
    return <FileIcon className="w-5 h-5 text-red-400" />;
  return <FileIcon className="w-5 h-5 text-gray-400" />;
}


// ── Shared field styles (teacher tokens) ─────────────────────────────────────

const fieldBase =
  "w-full rounded-xl border bg-white px-3.5 text-[13.5px] text-[var(--tc-ink)] placeholder:text-[var(--tc-subtle)] outline-none transition-[border-color,box-shadow] focus:border-[var(--tc-brand)]/50 focus:ring-4 focus:ring-[var(--tc-brand)]/10 disabled:cursor-not-allowed disabled:bg-[var(--tc-sunken)] disabled:opacity-60";
const fieldBorder = (invalid?: boolean) => (invalid ? "border-rose-300 ring-4 ring-rose-500/10" : "border-[var(--tc-line-strong)]");

function FieldLabel({ children, required, optional, htmlFor }: { children: ReactNode; required?: boolean; optional?: boolean; htmlFor?: string }) {
  return (
    <Label htmlFor={htmlFor} className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--tc-ink)]">
      {children}
      {required && <span className="text-rose-500" aria-hidden>*</span>}
      {optional && <span className="font-normal text-[var(--tc-subtle)]">(optional)</span>}
    </Label>
  );
}

function FieldError({ show, children }: { show: boolean; children: ReactNode }) {
  if (!show) return null;
  return (
    <p className="flex items-center gap-1 text-[11.5px] font-medium text-rose-600">
      <AlertCircle className="size-3.5" /> {children}
    </p>
  );
}

// ── FieldSelect Component ────────────────────────────────────────────────────

// ── Generic item shape ─────────────────────────────────────
export interface SelectItem {
  id: string;
  label: string;
}

// ── Adapter — converts any shape to SelectItem ─────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toSelectItems(items: any[], idKey: string, labelKey: string): SelectItem[] {
  return items.map(i => ({ id: i[idKey], label: i[labelKey] }));
}

// ── Single reusable component ──────────────────────────────
interface FieldSelectProps {
  label: string;
  placeholder: string;
  value: string;
  items: SelectItem[];
  loading?: boolean;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  emptyMessage?: string;
  icon?: React.ReactNode;
  onChange: (id: string, label: string) => void;
}

export function FieldSelect({
  label, placeholder, value, items, loading, disabled, required, invalid,
  emptyMessage = "No options available", icon, onChange,
}: FieldSelectProps) {
  const [open, setOpen] = useState(false);
  const selected = items.find(i => i.id === value);
  const isDisabled = disabled || loading;

  return (
    <div className="space-y-1.5">
      {label && (
        <FieldLabel required={required}>
          {icon}
          {label}
        </FieldLabel>
      )}
      <DropdownMenu onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild disabled={isDisabled}>
          <button
            type="button"
            aria-invalid={invalid || undefined}
            className={cn(
              fieldBase,
              fieldBorder(invalid),
              "flex h-11 items-center justify-between gap-2 text-left",
              selected && "border-[var(--tc-brand)]/30 bg-[var(--tc-brand-softer)]",
              open && "border-[var(--tc-brand)]/50 ring-4 ring-[var(--tc-brand)]/10",
            )}
          >
            <span className={cn("truncate", selected ? "font-medium text-[var(--tc-ink)]" : "text-[var(--tc-subtle)]")}>
              {loading ? "Loading…" : selected?.label ?? placeholder}
            </span>
            {loading
              ? <Loader2 className="size-4 shrink-0 animate-spin text-[var(--tc-subtle)]" />
              : <ChevronDown className={cn("size-4 shrink-0 text-[var(--tc-subtle)] transition-transform duration-200", open && "rotate-180")} />
            }
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          className="z-50 max-h-72 w-(--radix-dropdown-menu-trigger-width) overflow-y-auto rounded-xl border border-[var(--tc-line)] bg-white p-1.5 shadow-[var(--tc-shadow-lg)]"
          align="start" sideOffset={6}
        >
          <DropdownMenuGroup>
            {items.length === 0 ? (
              <div className="px-3 py-6 text-center text-[13px] text-[var(--tc-subtle)]">{emptyMessage}</div>
            ) : items.map(item => (
              <DropdownMenuItem
                key={item.id}
                className={cn(
                  "cursor-pointer rounded-lg px-3 py-2.5 text-[13px] transition-colors",
                  value === item.id ? "bg-[var(--tc-brand)] font-medium text-white focus:bg-[var(--tc-brand)] focus:text-white" : "text-[var(--tc-ink)]",
                )}
                onClick={() => onChange(item.id, item.label)}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="truncate">{item.label}</span>
                  {value === item.id && <Check className="size-4 shrink-0" />}
                </div>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

// ── FormSection Component ────────────────────────────────────────────────────

function FormSection({
  step, title, description, icon: Icon, done, optional, aside, children,
}: {
  step: number;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  done?: boolean;
  optional?: boolean;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.32, delay: step * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="tc-card overflow-hidden"
      aria-labelledby={`sl-step-${step}`}
    >
      <header className="flex items-center justify-between gap-3 border-b border-[var(--tc-line)] px-4 py-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors",
              done ? "bg-emerald-500 text-white" : "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]",
            )}
          >
            {done ? <Check className="size-4" /> : <Icon className="size-[18px]" />}
          </span>
          <div className="min-w-0">
            <h2 id={`sl-step-${step}`} className="flex items-center gap-2 text-[14px] font-semibold text-[var(--tc-ink)]">
              <span className="tc-num text-[var(--tc-subtle)]">{String(step).padStart(2, "0")}</span>
              {title}
              {optional && (
                <span className="rounded-full bg-[var(--tc-sunken)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--tc-subtle)]">Optional</span>
              )}
            </h2>
            <p className="truncate text-[12px] text-[var(--tc-subtle)]">{description}</p>
          </div>
        </div>
        {aside}
      </header>
      <div className="space-y-4 p-4 sm:p-5">{children}</div>
    </motion.section>
  );
}

// ── FileRow Component ────────────────────────────────────────────────────────

interface FileRowProps {
  entry: UploadFile;
  index: number;
  total: number;
  onRemove: (uid: string) => void;
  onRetry: (uid: string) => void;
  onMove: (index: number, direction: -1 | 1) => void;
  onDragStart: (e: DragEvent<HTMLDivElement>, idx: number) => void;
  onDragOver: (e: DragEvent<HTMLDivElement>, idx: number) => void;
  onDrop: (e: DragEvent<HTMLDivElement>, idx: number) => void;
  isDragTarget: boolean;
}

const iconBtnSm =
  "flex size-8 items-center justify-center rounded-lg text-[var(--tc-subtle)] outline-none transition-colors hover:bg-[var(--tc-sunken)] hover:text-[var(--tc-ink)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:pointer-events-none disabled:opacity-30";

function FileRow({ entry, index, total, onRemove, onRetry, onMove, onDragStart, onDragOver, onDrop, isDragTarget }: FileRowProps) {
  const { uid, displayName, displaySize, displayMimeType, status, progress, error } = entry;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <div
        draggable
        onDragStart={(e) => onDragStart(e, index)}
        onDragOver={(e) => onDragOver(e, index)}
        onDrop={(e) => onDrop(e, index)}
        className={cn(
          "group flex select-none items-center gap-3 rounded-xl border bg-white p-2.5 transition-all sm:p-3",
          isDragTarget && "scale-[1.01] border-[var(--tc-brand)]/50 bg-[var(--tc-brand-softer)] shadow-[var(--tc-shadow)]",
          !isDragTarget && status === "error" && "border-rose-200 bg-rose-50/50",
          !isDragTarget && status === "done" && "border-emerald-200",
          !isDragTarget && status !== "error" && status !== "done" && "border-[var(--tc-line)]",
        )}
      >
        <GripVertical className="hidden size-4 shrink-0 cursor-grab text-[var(--tc-line-strong)] group-hover:text-[var(--tc-subtle)] md:block" aria-hidden />

        <div className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-lg",
          status === "done" ? "bg-emerald-50" : status === "error" ? "bg-rose-100" : "bg-[var(--tc-sunken)]",
        )}>
          {getFileIcon(displayMimeType)}
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center justify-between gap-2">
            <p className="truncate text-[13px] font-medium text-[var(--tc-ink)]">{displayName}</p>
            <span className="hidden shrink-0 text-[11.5px] text-[var(--tc-subtle)] sm:inline">{formatBytes(displaySize)}</span>
          </div>
          {status === "error" ? (
            <p className="truncate text-[11.5px] text-rose-600">{error}</p>
          ) : (
            <div className="flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--tc-brand-soft)]">
                <div
                  className={cn("h-full rounded-full transition-all duration-300", status === "done" ? "bg-emerald-500" : "bg-[var(--tc-brand)]")}
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="tc-num w-12 shrink-0 text-right text-[11.5px] text-[var(--tc-subtle)]">
                {status === "done" ? "Ready" : status === "idle" ? "Queued" : `${progress}%`}
              </span>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center">
          {status === "uploading" && <Loader2 className="mx-2 size-4 animate-spin text-[var(--tc-brand)]" aria-label="Uploading" />}
          {status === "done" && <CheckCircle2 className="mx-2 hidden size-[18px] text-emerald-500 sm:block" aria-label="Uploaded" />}
          {status === "error" && (
            <button type="button" onClick={() => onRetry(uid)} aria-label={`Retry ${displayName}`} title="Retry" className={cn(iconBtnSm, "text-rose-500 hover:bg-rose-100 hover:text-rose-600")}>
              <RefreshCw className="size-4" />
            </button>
          )}
          {total > 1 && (
            <>
              <button type="button" onClick={() => onMove(index, -1)} disabled={index === 0} aria-label={`Move ${displayName} up`} className={iconBtnSm}>
                <ArrowUp className="size-4" />
              </button>
              <button type="button" onClick={() => onMove(index, 1)} disabled={index === total - 1} aria-label={`Move ${displayName} down`} className={iconBtnSm}>
                <ArrowDown className="size-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onRemove(uid)}
            disabled={status === "uploading"}
            aria-label={`Remove ${displayName}`}
            title="Remove"
            className={cn(iconBtnSm, "hover:bg-rose-50 hover:text-rose-600")}
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}

// ── SetQuestionsModal Component ──────────────────────────────────────────────

interface SetQuestionsModalProps {
  open: boolean;
  /** "submit": opened by the Submit button (offers skip-and-submit). "attach": opened from the checklist. */
  mode: "submit" | "attach";
  subjectLabel?: string | null;
  classroomLabel?: string | null;
  onSkip: () => void;
  onConfirm: (quizId: string) => void;
  onDismiss: () => void;
  isSubmitting: boolean;
}

function SetQuestionsModal({
  open, mode, subjectLabel, classroomLabel, onSkip, onConfirm, onDismiss, isSubmitting,
}: SetQuestionsModalProps) {
  const [quizId, setQuizId] = useState("");
  const safeSubjectLabel = (subjectLabel ?? "").trim();
  const safeClassroomLabel = (classroomLabel ?? "").trim();

  useEffect(() => {
    if (open) setQuizId("");
  }, [open]);

  const confirm = () => {
    const id = quizId.trim();
    if (id) onConfirm(id);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onDismiss()}>
      <DialogContent className="max-w-md gap-0 overflow-hidden rounded-2xl p-0" showCloseButton={false}>
        <div className="tc-hero relative px-5 py-4 text-white">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
                <ListChecks className="size-5" />
              </span>
              <div>
                <DialogTitle className="text-[15px] font-semibold text-white">{mode === "submit" ? "Add a quiz before submitting?" : "Attach a quiz"}</DialogTitle>
                <DialogDescription className="text-xs text-white/70">Students take it after the lesson.</DialogDescription>
              </div>
            </div>
            <button type="button" onClick={onDismiss} aria-label="Close" className="flex size-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/15">
              <X className="size-4" />
            </button>
          </div>
          {(safeSubjectLabel || safeClassroomLabel) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {safeClassroomLabel && <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium">{safeClassroomLabel}</span>}
              {safeSubjectLabel && <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium">{safeSubjectLabel}</span>}
            </div>
          )}
        </div>

        <div className="space-y-4 p-5">
          <div className="space-y-1.5">
            <FieldLabel htmlFor="sl-quiz-id">Quiz ID</FieldLabel>
            <div className="flex gap-2">
              <input
                id="sl-quiz-id"
                type="text"
                value={quizId}
                autoFocus
                onChange={(e) => setQuizId(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && confirm()}
                placeholder="Enter quiz ID"
                className={cn(fieldBase, fieldBorder(), "h-11 flex-1")}
              />
              <button
                type="button"
                onClick={confirm}
                disabled={!quizId.trim() || isSubmitting}
                className="h-11 rounded-xl bg-[var(--tc-brand)] px-5 text-[13px] font-semibold text-white outline-none transition-colors hover:bg-[var(--tc-brand-hover)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[var(--tc-line-strong)]"
              >
                {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : "Attach"}
              </button>
            </div>
            <a
              href="/teacher/quiz"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--tc-brand)] hover:underline"
            >
              Find a quiz ID in My Quizzes <ExternalLink className="size-3" />
            </a>
          </div>

          <div className="border-t border-[var(--tc-line)] pt-3">
            {mode === "submit" ? (
              <button
                type="button"
                onClick={onSkip}
                disabled={isSubmitting}
                className="w-full rounded-xl py-2.5 text-[13px] font-semibold text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-sunken)] hover:text-[var(--tc-brand)] disabled:opacity-50"
              >
                Skip — submit without a quiz
              </button>
            ) : (
              <button
                type="button"
                onClick={onDismiss}
                className="w-full rounded-xl py-2.5 text-[13px] font-semibold text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-sunken)]"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Component ───────────────────────────────────────────────────────────

const SubmitLesson = () => {
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>();
  const isAdminRole = user?.roleName === "Administrator" || user?.roleName === "SuperAdministrator" || user?.roleName === "HeadTeacher";
  const DEBUG_SUBMIT_LESSON = true;

  const debugLog = useCallback((_: string, payload?: unknown) => {
    if (!DEBUG_SUBMIT_LESSON) return;
    // const ts = new Date().toISOString();
    if (payload !== undefined) {
      //console.log(`[SubmitLesson][${ts}] ${label}`, payload);
      return;
    }
    //console.log(`[SubmitLesson][${ts}] ${label}`);
  }, [DEBUG_SUBMIT_LESSON]);

  // ── Data State ──
  const [classrooms, setClassrooms] = useState<SelectItem[]>([]);
  const [subjects, setSubjects] = useState<SelectItem[]>([]);
  const [roleDataClassrooms, setRoleDataClassrooms] = useState<any[]>([]);
  const [topics, setTopics] = useState<SelectItem[]>([]);
  const [subTopics, setSubTopics] = useState<SelectItem[]>([]);
  const [topicsData, setTopicsData] = useState<any[]>([]);

  const [loadingClassrooms, setLoadingClassrooms] = useState(true);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [loadingTopics, setLoadingTopics] = useState(false);
  const [loadingSubTopics] = useState(false);

  // ── Form State ──
  const [classroomId, setClassroomId] = useState("");
  const [classroomLabel, setClassroomLabel] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [subjectLabel, setSubjectLabel] = useState("");
  const [topicId, setTopicId] = useState("");
  const [topicLabel, setTopicLabel] = useState("");
  const [subTopicValue, setSubTopicValue] = useState("");
  const [subTopicId, setSubTopicId] = useState("");
  const [aim, setAim] = useState("");
  const [description, setDescription] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [fetchedSubjects, setFetchedSubjects] = useState<SubjectItem[]>([]);

  // ── Upload State ──
  const [uploadFiles, setUploadFiles] = useState<UploadFile[]>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── AI Material Request State ──
  const [aiFeatureEnabled, setAiFeatureEnabled] = useState<boolean | null>(null);
  const [aiChecking, setAiChecking] = useState(false);
  const [shouldGenerateImage, setShouldGenerateImage] = useState(true);
  const [imageMaterialWords, setImageMaterialWords] = useState("");
  const [imageCount, setImageCount] = useState(1);

  // ── Post-submit generation tracking ──
  const [submittedLesson, setSubmittedLesson] = useState<{
    lessonId: string;
    status: string;
  } | null>(null);
  const [genStatus, setGenStatus] = useState<string | null>(null);
  const [genImages, setGenImages] = useState<GeneratedLessonImage[]>([]);
  const [genImagesLoading, setGenImagesLoading] = useState(false);

  // Shown right after a plain submit (no AI-tracking screen) — the entry
  // point into scheduling a Live Class for the lesson that was just
  // submitted, per the brief's "right after a teacher submits a lesson"
  // placement.
  const [schedulePrompt, setSchedulePrompt] = useState<{ lessonId: string; status: string } | null>(null);



  const dragItemIdx = useRef<number | null>(null);
  const [dragTargetIdx, setDragTargetIdx] = useState<number | null>(null);

  // ── Draft State ──
  const [draftTimestamp, setDraftTimestamp] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<LessonDraft | null>(null);
  const draftRestored = useRef(false);

  // ── Submission State ──
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [serverDraftSaved, setServerDraftSaved] = useState(false);
  const [showQuizModal, setShowQuizModal] = useState(false);
  const [attachedQuizId, setAttachedQuizId] = useState<string | null>(null);
  const [quizModalMode, setQuizModalMode] = useState<"submit" | "attach">("submit");
  // Inline field errors appear only after a submit attempt, not while typing.
  const [showErrors, setShowErrors] = useState(false);
  // const [loading, setLoading] = useState(false);
  const [isLoadingSubjects, setIsLoadingSubjects] = useState(false);


  // fetch class teacher subject
  useEffect(() => {
    if (!user?.id) return;
    const roleData = user?.roleData;
    const htClassrooms = roleData && isTeacherRoleData(roleData) ? roleData.classrooms : [];
    const classroomIds = htClassrooms.map((c) => c.classroomId).filter(Boolean);
    if (classroomIds.length === 0) return;
    // setLoading(true)
    setIsLoadingSubjects(true)
    Promise.all(
      classroomIds.map((id) =>
        schoolService.getSubjectsByClassroomId(id)
          .then((res) => {
            const data = (res.data as any)?.data;
            return [
              ...(data?.majorSubjects ?? []),
              ...(data?.minorSubjects ?? []),
            ].map((s: any) => ({
              subjectId: String(s.id ?? s.subjectId ?? ""),
              subjectName: String(s.subject ?? s.subjectName ?? s.name ?? ""),
              classroomId: id,
            }));
          })
          .catch(() => [] as SubjectItem[])
          .finally(() => {
            // setLoading(false);
            setIsLoadingSubjects(false);
          })
      )
    ).then((results) => {
      const seen = new Set<string>();
      const all: SubjectItem[] = [];

      for (const batch of results) {
        for (const item of batch) {
          if (!item.subjectId || !item.subjectName) {
            continue;
          }
          if (seen.has(item.subjectId)) continue;
          seen.add(item.subjectId);
          all.push(item);
        }
      }
      setFetchedSubjects(all);
    });
  }, [user?.id, user?.roleData, classroomId]);

  // ── Draft Logic ──
  useEffect(() => {
    if (!user?.id || draftRestored.current) return;
    const saved = localData.retrieve<LessonDraft>(draftKey(user.id));
    if (saved && (saved.aim || saved.classroomId || saved.uploadedFiles?.length > 0)) {
      setPendingDraft(saved);
    }
  }, [user?.id]);

  const completedCount = uploadFiles.filter((f) => f.status === "done").length;

  useEffect(() => {
    if (!user?.id || !draftRestored.current) return;
    if (!classroomId && !aim && !description && completedCount === 0) return;

    const draft: LessonDraft = {
      savedAt: new Date().toISOString(),
      classroomId, classroomLabel,
      subjectId, subjectLabel,
      topicId, topicLabel,
      subTopicId, subTopicValue, aim, description,
      scheduledDate, scheduledTime, durationMinutes,
      uploadedFiles: uploadFiles
        .filter((f) => f.status === "done" && f.result)
        .map((f) => ({
          uid: f.uid,
          name: f.displayName,
          size: f.displaySize,
          mimeType: f.displayMimeType,
          result: f.result!,
        })),
    };

    localData.save(draftKey(user.id), draft);
    setDraftTimestamp(draft.savedAt);
  }, [classroomId, subjectId, topicId, subTopicId, subTopicValue, aim, description, scheduledDate, scheduledTime, durationMinutes, completedCount]);

  const restoreDraft = (draft: LessonDraft) => {
    setClassroomId(draft.classroomId ?? "");
    setClassroomLabel(draft.classroomLabel ?? "");
    setSubjectId(draft.subjectId ?? "");
    setSubjectLabel(draft.subjectLabel ?? "");
    setTopicId(draft.topicId ?? "");
    setTopicLabel(draft.topicLabel ?? "");
    setSubTopicId(draft.subTopicId ?? "");
    setSubTopicValue(draft.subTopicValue ?? "");
    setAim(draft.aim ?? "");
    setDescription(draft.description ?? "");
    setScheduledDate(normalizeDateInput(draft.scheduledDate ?? ""));
    setScheduledTime(draft.scheduledTime ?? "");
    setDurationMinutes(draft.durationMinutes ?? "");

    if (draft.uploadedFiles.length > 0) {
      const restored: UploadFile[] = draft.uploadedFiles.map((f) => ({
        uid: f.uid,
        displayName: f.name,
        displaySize: f.size,
        displayMimeType: f.mimeType,
        status: "done" as const,
        progress: 100,
        result: f.result,
      }));
      setUploadFiles(restored);
    }

    setDraftTimestamp(draft.savedAt);
    setPendingDraft(null);
    draftRestored.current = true;
    toast.success("Draft restored");
  };

  const discardDraft = () => {
    if (user?.id) localData.remove(draftKey(user.id));
    setPendingDraft(null);
    setDraftTimestamp(null);
    draftRestored.current = true;
  };

  useEffect(() => {
    if (!user?.id) return;
    const saved = localData.retrieve<LessonDraft>(draftKey(user.id));
    if (!saved) draftRestored.current = true;
  }, [user?.id]);

  // ── Data Fetching ──
  useEffect(() => {
    if (!user?.id) return;

    const fetchUserData = async () => {
      try {
        if (user?.roleName === "Administrator" || user?.roleName === "SuperAdministrator") {
          const classroomsRes = await schoolService.getAllClassRooms();
          const raw: Record<string, unknown>[] =
            (classroomsRes.data as any)?.data?.classrooms ?? (classroomsRes.data as any)?.data ?? [];
          setClassrooms(raw.map((r) => ({ id: String(r.id), label: extractLabel(r) })));
          setLoadingClassrooms(false);
          return;
        }

        // Use roleData already loaded by AuthContext — no extra API call needed
        const roleData = user.roleData;

        if (roleData && isTeacherRoleData(roleData)) {
          const classroomsData = roleData.classrooms;

          if (classroomsData.length > 0) {
            setRoleDataClassrooms(classroomsData);
            setClassrooms(
              classroomsData.map((c, index) => ({
                id: c.classroomId,
                label: c.className || `Classroom ${index + 1}`,
              }))
            );
          } else {
            setClassrooms([]);
          }
        } else {
          setClassrooms([]);
        }
        setLoadingClassrooms(false);
      } catch {
        toast.error("Could not load user data");
        setLoadingClassrooms(false);
      }
    };

    fetchUserData();
  }, [user?.id, user?.roleData, isAdminRole]);

  useEffect(() => {
    if (!classroomId) return;
    setSubjectId(""); setSubjectLabel("");
    setTopicId(""); setTopicLabel("");
    setSubTopicId(""); setSubTopicValue("");
    setSubjects([]); setTopics([]); setSubTopics([]);

    if (user?.roleName === "Administrator" || user?.roleName === "SuperAdministrator" || user?.roleName === "HeadTeacher") {
      setLoadingSubjects(true);
      schoolService.getSubjectsByClassroomId(classroomId)
        .then((res) => {
          const data = (res.data as any)?.data;
          const major: any[] = data?.majorSubjects ?? [];
          const minor: any[] = data?.minorSubjects ?? [];
          const all = [...major, ...minor];
          setSubjects(all.map((r: any) => ({
            id: String(r.subjectId ?? r.id),
            label: String(r.subjectName ?? r.name ?? r.subject ?? ""),
          })));
        })
        .catch(() => toast.error("Could not load subjects"))
        .finally(() => setLoadingSubjects(false));
      return;
    }

    if (roleDataClassrooms.length > 0) {
      const selectedClass = roleDataClassrooms.find(
        (c: any) => String(c.classroomId) === classroomId
      );
      const subjectsData = selectedClass?.subjects;
      if (subjectsData && Array.isArray(subjectsData) && subjectsData.length > 0) {
        setSubjects(subjectsData.map((s: any) => ({ id: String(s.subjectId), label: s.subjectName })));
        return;
      }
    }

    setSubjects([]);
  }, [classroomId, roleDataClassrooms, isAdminRole]);

  useEffect(() => {
    if (!subjectId) return;
    setTopicId(""); setTopicLabel("");
    setSubTopicValue("");
    setTopics([]); setSubTopics([]); setTopicsData([]);
    setLoadingTopics(true);

    schoolService.getSubjectCurriculum(subjectId, classroomId)
      .then((res) => {
        const raw = (res.data as any)?.data ?? (res.data as any)?.Data ?? {};
        // Support both PascalCase (curriculum API) and camelCase
        const topics: any[] = raw.Topics ?? raw.topics ?? [];
        setTopicsData(topics);
        setTopics(topics.map((t: any) => ({
          id: String(t.Id ?? t.id ?? t.topicId),
          label: String(t.Name ?? t.name ?? t.topicName ?? ""),
        })));
      })
      .catch(() => { setTopics([]); toast.error("Could not load topics"); })
      .finally(() => setLoadingTopics(false));
  }, [subjectId, classroomId]);

  useEffect(() => {
    if (!topicId) { setSubTopics([]); return; }
    setSubTopicId("");
    setSubTopicValue("");
    const matched = topicsData.find(
      (t: any) => String(t.Id ?? t.id ?? t.topicId) === topicId
    );
    const subs: SelectItem[] = (matched?.SubTopics ?? matched?.subTopics ?? []).map((s: any) => ({
      id: String(s.Id ?? s.id ?? s.subTopicId),
      label: String(s.Name ?? s.name ?? ""),
    }));
    setSubTopics(subs);
  }, [topicId, topicsData]);

  // ── AI Image Feature Gate ──
  useEffect(() => {
    if (!user?.id) return;
    if (aiFeatureEnabled !== null) return;
    setAiChecking(true);
    imageGenerationService
      .checkFeature(AI_IMAGE_FEATURE_KEY)
      .then((res) => setAiFeatureEnabled(res.data?.data?.isEnabled ?? false))
      .catch(() => setAiFeatureEnabled(false))
      .finally(() => setAiChecking(false));
  }, [user?.id, aiFeatureEnabled]);

  // ── Upload Logic ──
  const runUpload = useCallback(async (uid: string, file: File, sig: CloudinarySignature | SupabaseUploadToken | null) => {
    setUploadFiles((p) => p.map((f) => f.uid === uid ? { ...f, status: "uploading" } : f));
    try {
      const isPdf = file.type === "application/pdf";
      let result: MediaFilePayload;

      if (isPdf && sig && 'uploadUrl' in sig) {
        // Upload PDF to Supabase
        const res = await uploadToSupabase(file, sig as SupabaseUploadToken, (pct) =>
          setUploadFiles((p) => p.map((f) => f.uid === uid ? { ...f, progress: pct } : f))
        );
        // console.log("[SubmitLesson] supabase upload result", res);
        result = {
          fileName: file.name,
          originalFileName: file.name,
          fileExtension: "pdf",
          mediaType: resolveMediaType(file.type),
          cloudinaryUrl: res.publicUrl,   // Supabase public URL → stored in CloudinaryUrl field
          publicId: res.bucketPath,        // Supabase bucket path → stored in PublicId field
          fileSizeBytes: file.size,
          displayOrder: 0,
        };
      } else {
        // Upload to Cloudinary (audio, video, image, documents)
        const res = await uploadToCloudinary(file, sig as CloudinarySignature, (pct) =>
          setUploadFiles((p) => p.map((f) => f.uid === uid ? { ...f, progress: pct } : f))
        );
        const ext = res.format || file.name.split(".").pop() || "";
        result = {
          fileName: `${res.original_filename}.${ext}`,
          originalFileName: file.name,
          fileExtension: ext,
          mediaType: resolveMediaType(file.type),
          cloudinaryUrl: res.secure_url,
          publicId: res.public_id,
          fileSizeBytes: res.bytes,
          displayOrder: 0,
          ...(res.duration != null ? { duration: Math.round(res.duration) } : {}),
        };
      }

      setUploadFiles((p) =>
        p.map((f) => f.uid === uid ? { ...f, status: "done", progress: 100, result } : f)
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      setUploadFiles((p) =>
        p.map((f) => f.uid === uid ? { ...f, status: "error", error: msg, progress: 0 } : f)
      );
    }
  }, []);

  const processFiles = useCallback(async (fileList: FileList) => {
    const incoming: UploadFile[] = Array.from(fileList).map((file) => ({
      uid: uuidv4(),
      file,
      displayName: file.name,
      displaySize: file.size,
      displayMimeType: file.type,
      status: "idle" as const,
      progress: 0,
    }));


    setUploadFiles((p) => [...p, ...incoming]);

    // Cloudinary signatures are general-purpose (no destination baked in) and
    // safe to share across every non-PDF file in this batch. Supabase tokens
    // are the opposite — uploadUrl/bucketPath point at one specific object,
    // so each PDF must fetch its own token or concurrent uploads would all
    // land on the same path and silently overwrite each other.
    const hasOthers = Array.from(fileList).some(f => f.type !== "application/pdf");

    let cloudinarySig: CloudinarySignature | null = null;

    try {
      if (hasOthers) {
        const firstOther = Array.from(fileList).find(f => f.type !== "application/pdf");
        const r = await lessonService.getUploadSignature(resolveMediaType(firstOther?.type ?? "video/mp4") as import("@/services/lesson").LessonMediaTypeValue);
        cloudinarySig = (r.data as any).data as CloudinarySignature;
      }
    } catch {
      const uids = new Set(incoming.filter((f) => f.file?.type !== "application/pdf").map((f) => f.uid));
      setUploadFiles((p) =>
        p.map((f) => uids.has(f.uid) ? { ...f, status: "error", error: "Could not get upload credentials" } : f)
      );
      toast.error("Could not get upload credentials");
    }

    await runConcurrent(incoming, UPLOAD_CONCURRENCY, async ({ uid, file }) => {
      const isPdf = file!.type === "application/pdf";
      if (!isPdf) {
        if (!cloudinarySig) return;
        return runUpload(uid, file!, cloudinarySig);
      }
      try {
        const r = await lessonService.getSupabaseUploadToken(file!.name || "lesson-material");
        // Support both TResponse<T> wrapper ({ data: {...} }) and bare response
        const sig = ((r.data as any).data ?? r.data) as SupabaseUploadToken;
        return runUpload(uid, file!, sig);
      } catch {
        setUploadFiles((p) =>
          p.map((f) => f.uid === uid ? { ...f, status: "error", error: "Could not get upload credentials" } : f)
        );
      }
    });
  }, [runUpload]);

  const handleRetry = useCallback(async (uid: string) => {
    const entry = uploadFiles.find((f) => f.uid === uid);
    if (!entry?.file) return;
    const isPdf = entry.file.type === "application/pdf";
    let sig: CloudinarySignature | SupabaseUploadToken | null = null;
    try {
      if (isPdf) {
        const r = await lessonService.getSupabaseUploadToken("lesson-material");
        sig = (r.data as any).data as SupabaseUploadToken;
      } else {
        const r = await lessonService.getUploadSignature(resolveMediaType(entry.file.type) as import("@/services/lesson").LessonMediaTypeValue);
        sig = (r.data as any).data as CloudinarySignature;
      }
    } catch {
      toast.error("Could not get upload credentials");
      return;
    }
    await runUpload(uid, entry.file, sig);
  }, [uploadFiles, runUpload]);

  const handleRemove = useCallback((uid: string) =>
    setUploadFiles((p) => p.filter((f) => f.uid !== uid)), []);

  // ── Drag & Drop ──
  const handleDZDragOver = (e: DragEvent<HTMLDivElement>) => { e.preventDefault(); setIsDraggingOver(true); };
  const handleDZDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node)) setIsDraggingOver(false);
  };
  const handleDZDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setIsDraggingOver(false);
    if (e.dataTransfer.files.length > 0) processFiles(e.dataTransfer.files);
  };

  const handleRowDragStart = (e: DragEvent<HTMLDivElement>, idx: number) => {
    dragItemIdx.current = idx; e.dataTransfer.effectAllowed = "move";
  };
  const handleRowDragOver = (e: DragEvent<HTMLDivElement>, idx: number) => {
    e.preventDefault(); e.dataTransfer.dropEffect = "move"; setDragTargetIdx(idx);
  };
  const handleRowDrop = (e: DragEvent<HTMLDivElement>, idx: number) => {
    e.preventDefault(); setDragTargetIdx(null);
    if (dragItemIdx.current === null || dragItemIdx.current === idx) return;
    setUploadFiles((p) => {
      const arr = [...p];
      const [moved] = arr.splice(dragItemIdx.current!, 1);
      arr.splice(idx, 0, moved);
      return arr;
    });
    dragItemIdx.current = null;
  };

  // ── Validation ──
  const allUploaded = uploadFiles.length > 0 && uploadFiles.every((f) => f.status === "done");
  const isUploading = uploadFiles.some((f) => f.status === "uploading" || f.status === "idle");
  const busy = isSubmitting || isSavingDraft;

  const formValid = !!classroomId && !!subjectId && !!topicId && subTopicValue.trim().length > 0 &&
    aim.trim().length > 0 && description.trim().length > 0;

  // Save Draft: requires form completion only (media is optional)
  const canSaveDraft = formValid && !busy;

  const hasUploadErrors = uploadFiles.some((f) => f.status === "error");
  const hasPendingUploads = uploadFiles.some((f) => f.status === "uploading" || f.status === "idle");

  // Submit: requires form completion, and no active/failed upload states
  // (media remains optional)
  const canSubmit = formValid && !hasUploadErrors && !hasPendingUploads && !busy;

  useEffect(() => {
    debugLog("Date state changed", {
      scheduledDate,
      localMinDate: toLocalDateInputValue(new Date()),
      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
    });
  }, [scheduledDate, debugLog]);

  useEffect(() => {
    debugLog("Submit gate state", {
      formValid,
      hasUploadErrors,
      hasPendingUploads,
      busy,
      canSubmit,
      showQuizModal,
      uploadFiles: uploadFiles.map((f) => ({ uid: f.uid, status: f.status })),
    });
  }, [formValid, hasUploadErrors, hasPendingUploads, busy, canSubmit, showQuizModal, uploadFiles, debugLog]);

  const step1Done = !!classroomId && !!subjectId && !!topicId && subTopicValue.trim().length > 0;
  const step2Done = aim.trim().length > 0 && description.trim().length > 0;
  const step3Done = allUploaded;

  // scheduledDate is stored as a full ISO datetime (Calendar's onSelect uses
  // date.toISOString()), so strip any existing time before appending our own
  // — otherwise this produces "...T00:00:00.000ZT00:00:00", which .NET's
  // DateTime parser rejects.
  const buildAccessDate = (): string | null =>
    scheduledDate ? `${normalizeDateInput(scheduledDate)}T00:00:00` : null;

  const buildAccessTime = (): string | null =>
    scheduledTime ? `${scheduledTime}:00` : null;

  const buildMediaPayload = (): MediaFilePayload[] =>
    uploadFiles
      .filter((f) => f.status === "done" && f.result)
      .map((f, idx) => ({ ...f.result!, displayOrder: idx + 1 }));

  // `/teacher/live-class/new` is now a standalone form that builds its own
  // lesson via `POST /api/live-class/schedule` — it no longer needs (or
  // reads) a lesson handed off from here, so this is a plain navigation.
  const goScheduleLiveClass = () => {
    navigate("/teacher/live-class/new");
  };

  // ── AI Material Request ──
  // The request ships with POST api/lessons/submit (shouldGenerateImage /
  // imageMaterialWords / imageCount). Generation runs async on the backend
  // (immediately for auto-published lessons, after approval otherwise) and the
  // teacher tracks progress via the status/images endpoints.
  const aiRequestValid =
    imageMaterialWords.trim().length <= 2000 &&
    imageCount >= 1 && imageCount <= 5;

  const setImageCountSafe = (value: number) => {
    setImageCount(Math.min(5, Math.max(1, value)));
  };

  const handleLoadStatus = async (lessonId: string) => {
    setGenStatus(null);
    try {
      const res = await imageGenerationService.getStatus(lessonId);
      const data = res.data?.data as GenerationStatusResponse | undefined;
      setGenStatus(data?.status ?? null);
      return data?.status ?? null;
    } catch {
      return null;
    }
  };

  const handleLoadImages = async (lessonId: string) => {
    setGenImagesLoading(true);
    try {
      const res = await imageGenerationService.getImages(lessonId);
      setGenImages(res.data?.data?.images ?? []);
    } catch {
      // Ignore — user can refresh the status screen
    } finally {
      setGenImagesLoading(false);
    }
  };

  // Poll generation status while the success screen is open and generation
  // is still in flight (pending/queued/processing). Polling stops once the
  // status resolves or after a short budget for approval-pending lessons,
  // since generation won't start until an approver acts.
  useEffect(() => {
    if (!submittedLesson?.lessonId) return;
    const lessonId = submittedLesson.lessonId;
    const awaitingApproval = submittedLesson.status === "PendingApproval";
    const maxPolls = awaitingApproval ? 8 : 120;
    let polls = 0;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const tick = async () => {
      if (stopped) return;
      const status = await handleLoadStatus(lessonId);
      if (stopped) return;
      if (status === "Completed" || status === "Failed") {
        if (status === "Completed") await handleLoadImages(lessonId);
        return;
      }
      polls += 1;
      if (polls >= maxPolls) return;
      timer = setTimeout(tick, 5000);
    };

    void tick();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [submittedLesson?.lessonId]);

  // ── Submission ──
  const handleSaveDraft = async () => {
    if (!canSaveDraft) return;
    setIsSavingDraft(true);
    setServerDraftSaved(false);

    const mediaFiles = buildMediaPayload();
    const payload: DraftLessonPayload = {
      classroomId, subjectId, topicId,
      subTopicId,
      subTopic: subTopicValue.trim(),
      aim: aim.trim(),
      description: description.trim(),
      accessDate: buildAccessDate(),
      accessTime: buildAccessTime(),
      durationMinutes: durationMinutes ? Number(durationMinutes) : null,
      ...(mediaFiles.length > 0 ? { mediaFiles } : {}),
    };
    try {
      await lessonService.saveDraft(payload);
      setServerDraftSaved(true);
      setDraftTimestamp(new Date().toISOString());
      toast.success("Draft saved to server");
    } catch (err: unknown) {
      const e = err as { response?: { data?: { responseMessage?: string } }; message?: string };
      toast.error(e?.response?.data?.responseMessage ?? e?.message ?? "Could not save draft");
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleSubmit = () => {
    debugLog("Submit clicked", {
      canSubmit,
      formValid,
      hasPendingUploads,
      hasUploadErrors,
      busy,
      showQuizModal,
    });

    if (!canSubmit) {
      if (!formValid) {
        debugLog("Submit blocked: form invalid");
        setShowErrors(true);
        toast.error("Fill all required fields first");
        return;
      }
      if (hasPendingUploads) {
        debugLog("Submit blocked: uploads pending");
        toast.error("Please wait for uploads to complete");
        return;
      }
      if (hasUploadErrors) {
        debugLog("Submit blocked: upload errors");
        toast.error("Fix or remove failed uploads before submitting");
        return;
      }
      debugLog("Submit blocked: unknown gate state");
      return;
    }
    debugLog("Opening quiz modal");
    // If a quiz code was already attached, submit directly without re-opening the modal
    if (attachedQuizId !== null) {
      void handleConfirmSubmit(attachedQuizId);
      return;
    }
    setQuizModalMode("submit");
    setShowQuizModal(true);
  };

  const handleConfirmSubmit = async (quizId: string | null) => {
    debugLog("Confirm submit", { quizId });
    setShowQuizModal(false);
    setIsSubmitting(true);
    try {
      const mediaFiles = buildMediaPayload();

      // Guard: reject before hitting the API if any file is missing required URL fields
      const invalidFile = mediaFiles.find(f => !f.cloudinaryUrl || !f.publicId);
      if (invalidFile) {
        toast.error(`File "${invalidFile.fileName}" is missing upload URL. Please re-upload and try again.`);
        setIsSubmitting(false);
        return;
      }

      const payload: SubmitLessonPayload = {
        classroomId, subjectId, topicId,
        subTopicId,
        subTopic: subTopicValue.trim(),
        aim: aim.trim(),
        description: description.trim(),
        mediaFiles,
        accessDate: buildAccessDate(),
        accessTime: buildAccessTime(),
        durationMinutes: durationMinutes ? Number(durationMinutes) : null,
        quizId,
        // AI material generation request — only sent when the feature is
        // enabled for the school so existing behavior is unchanged otherwise.
        ...(aiFeatureEnabled === true
          ? {
            shouldGenerateImage,
            imageMaterialWords: imageMaterialWords.trim() ? imageMaterialWords.trim() : null,
            imageCount,
          }
          : {}),
      };

      // console.log("[SubmitLesson] submitting payload", JSON.stringify(payload, null, 2));
      const res = await lessonService.submitLesson(payload);
      const resData = (res.data as any)?.data as {
        lessonId?: string;
        status?: string;
      } | undefined;
      if (user?.id) localData.remove(draftKey(user.id));
      debugLog("Lesson submitted successfully");
      const lessonId = resData?.lessonId;
      const lessonStatus = resData?.status ?? "PendingApproval";
      if (lessonId && aiFeatureEnabled === true && shouldGenerateImage) {
        // Show status tracking screen for the requested AI materials.
        setSubmittedLesson({
          lessonId,
          status: lessonStatus,
        });
        void handleLoadStatus(lessonId);
        if (lessonStatus !== "PendingApproval") void handleLoadImages(lessonId);
        return;
      }
      toast.success(lessonStatus === "Approved" ? "Lesson published" : "Lesson submitted for approval");
      if (lessonId) {
        setSchedulePrompt({ lessonId, status: lessonStatus });
      } else {
        navigate("/teacher/my-lessons", { replace: true });
      }
    } catch (err: unknown) {
      const e = err as { response?: { data?: { responseMessage?: string } }; message?: string };
      debugLog("Lesson submit failed", {
        responseMessage: e?.response?.data?.responseMessage,
        message: e?.message,
      });
      toast.error(e?.response?.data?.responseMessage ?? e?.message ?? "Submission failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseStatus = () => {
    setSubmittedLesson(null);
    setGenStatus(null);
    setGenImages([]);
    navigate("/teacher/my-lessons", { replace: true });
  };

  // ── View helpers ──
  // Keyboard/touch alternative to drag-to-reorder.
  const moveFile = (index: number, direction: -1 | 1) => {
    setUploadFiles((p) => {
      const target = index + direction;
      if (target < 0 || target >= p.length) return p;
      const arr = [...p];
      [arr[index], arr[target]] = [arr[target], arr[index]];
      return arr;
    });
  };

  const openAttachQuiz = () => {
    setQuizModalMode("attach");
    setShowQuizModal(true);
  };

  const failedCount = uploadFiles.filter((f) => f.status === "error").length;
  const inFlightCount = uploadFiles.filter((f) => f.status === "uploading" || f.status === "idle").length;
  const requiredDone = [step1Done, aim.trim().length > 0, description.trim().length > 0].filter(Boolean).length;
  const readiness = Math.round((requiredDone / 3) * 100);

  const statusMessage = !formValid
    ? "Fill all required fields to continue"
    : hasPendingUploads
      ? "Please wait for uploads to complete"
      : hasUploadErrors
        ? "Fix or remove failed uploads"
        : "Ready to submit for approval";

  const checklist: { label: string; detail: string; state: "done" | "todo" | "warn" | "optional" | "busy" }[] = [
    {
      label: "Class & topic",
      detail: step1Done ? [classroomLabel, subjectLabel, topicLabel].filter(Boolean).join(" · ") : "Classroom, subject, topic, sub-topic",
      state: step1Done ? "done" : "todo",
    },
    { label: "Aim & objectives", detail: aim.trim() ? "Added" : "What students will learn", state: aim.trim() ? "done" : "todo" },
    { label: "Description", detail: description.trim() ? "Added" : "Activities and outcomes", state: description.trim() ? "done" : "todo" },
    {
      label: "Materials",
      detail:
        uploadFiles.length === 0
          ? "None added"
          : failedCount > 0
            ? `${failedCount} failed — retry or remove`
            : inFlightCount > 0
              ? `Uploading ${inFlightCount} of ${uploadFiles.length}…`
              : `${uploadFiles.length} file${uploadFiles.length === 1 ? "" : "s"} ready`,
      state: uploadFiles.length === 0 ? "optional" : failedCount > 0 ? "warn" : inFlightCount > 0 ? "busy" : "done",
    },
    {
      label: "Schedule",
      detail: scheduledDate
        ? `${new Date(scheduledDate).toLocaleDateString(undefined, { month: "short", day: "numeric" })}${scheduledTime ? ` · ${scheduledTime}` : ""}${durationMinutes ? ` · ${durationMinutes} min` : ""}`
        : "Not scheduled",
      state: scheduledDate ? "done" : "optional",
    },
  ];

  const submitLabel = isSubmitting ? "Submitting…" : attachedQuizId ? "Submit with quiz" : "Submit for approval";

  const quizChip = attachedQuizId ? (
    <div className="flex items-center gap-2 rounded-xl border border-[var(--tc-brand)]/20 bg-[var(--tc-brand-softer)] px-3 py-2 text-[12.5px]">
      <ListChecks className="size-4 shrink-0 text-[var(--tc-brand)]" />
      <span className="min-w-0 flex-1 truncate font-semibold tracking-wide text-[var(--tc-brand)]">{attachedQuizId}</span>
      <button type="button" onClick={() => setAttachedQuizId(null)} aria-label="Remove attached quiz" className="rounded-md p-0.5 text-[var(--tc-subtle)] hover:text-rose-600">
        <X className="size-3.5" />
      </button>
    </div>
  ) : (
    <button
      type="button"
      onClick={openAttachQuiz}
      className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--tc-line-strong)] px-3 py-2 text-[12.5px] font-semibold text-[var(--tc-muted)] transition-colors hover:border-[var(--tc-brand)]/40 hover:text-[var(--tc-brand)]"
    >
      <ListChecks className="size-4" /> Attach a quiz (optional)
    </button>
  );

  const submitButton = (className?: string) => (
    <button
      type="button"
      onClick={handleSubmit}
      disabled={busy}
      aria-disabled={!canSubmit}
      title={!canSubmit ? statusMessage : undefined}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold outline-none transition-all focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2",
        canSubmit
          ? "bg-[var(--tc-brand)] text-white shadow-[0_12px_28px_-14px_rgba(41,35,130,0.9)] hover:bg-[var(--tc-brand-hover)]"
          : "bg-[var(--tc-line)] text-[var(--tc-subtle)]",
        className,
      )}
    >
      {isSubmitting && <Loader2 className="size-4 animate-spin" />}
      {submitLabel}
    </button>
  );

  const saveDraftButton = (className?: string) => (
    <button
      type="button"
      onClick={handleSaveDraft}
      disabled={!canSaveDraft}
      title={canSaveDraft ? "Save your lesson draft (media files optional)" : "Complete the required fields to save a draft"}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-4 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
        canSaveDraft
          ? "border-[var(--tc-brand)]/30 bg-white text-[var(--tc-brand)] hover:bg-[var(--tc-brand-softer)]"
          : "cursor-not-allowed border-[var(--tc-line)] bg-[var(--tc-sunken)] text-[var(--tc-subtle)]",
        className,
      )}
    >
      {isSavingDraft ? <Loader2 className="size-4 animate-spin" /> : serverDraftSaved ? <CheckCircle2 className="size-4 text-emerald-500" /> : <Save className="size-4" />}
      {isSavingDraft ? "Saving…" : serverDraftSaved ? "Draft saved" : "Save draft"}
    </button>
  );

  // ── Render ──
  return (
    <>
      <div className="space-y-3 pb-32 sm:space-y-4 sm:pb-6">
        <TeacherMobileHeader title="Submit Lesson" onOpenNav={openMobileNav} />

        {/* Page header */}
        <motion.header
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="tc-hero relative overflow-hidden rounded-[var(--tc-radius)] p-4 text-white sm:p-5"
        >
          <div aria-hidden className="tc-hero-grid pointer-events-none absolute inset-0" />
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">New lesson</p>
              <h1 className="tc-display text-2xl font-semibold leading-tight">Submit a lesson</h1>
              <p className="mt-0.5 truncate text-[13px] text-white/70">
                {[classroomLabel, subjectLabel, topicLabel].filter(Boolean).join(" → ") ||
                  "Choose the class and topic, describe the lesson, add materials, then send it for approval."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {draftTimestamp && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11.5px] font-medium text-white/85">
                  <Save className="size-3" />
                  {serverDraftSaved ? "Saved" : "Auto-saved"} {relativeTime(draftTimestamp)}
                </span>
              )}
              {isAdminRole && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--tc-accent)] px-3 py-1 text-[11.5px] font-bold text-[var(--tc-brand-deep)]">
                  <Info className="size-3" />
                  Admin view
                </span>
              )}
            </div>
          </div>
        </motion.header>

        {/* Draft Restore Banner */}
        {pendingDraft && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            role="status"
            className="flex flex-col items-start justify-between gap-3 rounded-[var(--tc-radius)] border border-amber-200 bg-amber-50 p-3.5 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                <RotateCcw className="size-4" />
              </span>
              <div>
                <p className="text-[13.5px] font-semibold text-amber-900">You have an unsaved draft</p>
                <p className="text-[12px] text-amber-700">
                  Saved {relativeTime(pendingDraft.savedAt)}
                  {pendingDraft.aim && ` · “${pendingDraft.aim.slice(0, 48)}${pendingDraft.aim.length > 48 ? "…" : ""}”`}
                  {pendingDraft.uploadedFiles.length > 0 && ` · ${pendingDraft.uploadedFiles.length} file${pendingDraft.uploadedFiles.length === 1 ? "" : "s"}`}
                </p>
              </div>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              <button
                type="button"
                onClick={discardDraft}
                className="h-9 flex-1 rounded-xl px-4 text-[13px] font-semibold text-amber-800 transition-colors hover:bg-amber-100 sm:flex-none"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={() => restoreDraft(pendingDraft)}
                className="h-9 flex-1 rounded-xl bg-amber-600 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-amber-700 sm:flex-none"
              >
                Restore draft
              </button>
            </div>
          </motion.div>
        )}

        <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
          {/* ── Form ── */}
          <div className="min-w-0 space-y-3 sm:space-y-4">
            {/* Step 1: Class & Topic */}
            <FormSection step={1} title="Class & topic" description="Where this lesson belongs in the curriculum" icon={Layers} done={step1Done}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <FieldSelect
                    label="Classroom"
                    placeholder="Select classroom"
                    value={classroomId}
                    items={classrooms}
                    loading={loadingClassrooms}
                    required
                    invalid={showErrors && !classroomId}
                    emptyMessage="No classrooms assigned to you"
                    onChange={(id, label) => { setClassroomId(id); setClassroomLabel(label); draftRestored.current = true; }}
                  />
                  <FieldError show={showErrors && !classroomId}>Choose a classroom</FieldError>
                </div>
                <div className="space-y-1">
                  <FieldSelect
                    label="Subject"
                    placeholder={classroomId ? "Select subject" : "Select classroom first"}
                    value={subjectId}
                    items={
                      subjects.length > 0
                        ? subjects // already { id, label } shape
                        : fetchedSubjects.map(s => ({ id: s.subjectId, label: s.subjectName }))
                    }
                    loading={loadingSubjects || isLoadingSubjects}
                    disabled={!classroomId}
                    required
                    invalid={showErrors && !!classroomId && !subjectId}
                    emptyMessage="No subjects for this classroom"
                    onChange={(id, label) => { setSubjectId(id); setSubjectLabel(label); }}
                  />
                  <FieldError show={showErrors && !!classroomId && !subjectId}>Choose a subject</FieldError>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <FieldSelect
                    label="Topic"
                    placeholder={subjectId ? "Select topic" : "Select subject first"}
                    value={topicId}
                    items={topics}
                    loading={loadingTopics}
                    disabled={!subjectId}
                    required
                    invalid={showErrors && !!subjectId && !topicId}
                    emptyMessage="No topics in this subject's curriculum yet"
                    onChange={(id, label) => { setTopicId(id); setTopicLabel(label); }}
                  />
                  <FieldError show={showErrors && !!subjectId && !topicId}>Choose a topic</FieldError>
                </div>

                <div className="space-y-1.5">
                  <FieldLabel required htmlFor={subTopics.length > 0 ? undefined : "sl-subtopic"}>Sub-topic</FieldLabel>
                  {subTopics.length > 0 ? (
                    <FieldSelect
                      label=""
                      placeholder="Select sub-topic"
                      value={subTopicId}
                      items={subTopics}
                      loading={loadingSubTopics}
                      disabled={!topicId}
                      invalid={showErrors && !!topicId && !subTopicValue.trim()}
                      onChange={(id, label) => { setSubTopicId(id); setSubTopicValue(label); }}
                    />
                  ) : (
                    <div className="relative">
                      <input
                        id="sl-subtopic"
                        type="text"
                        value={subTopicValue}
                        onChange={(e) => setSubTopicValue(e.target.value)}
                        placeholder={loadingSubTopics ? "Loading…" : topicId ? "Type sub-topic" : "Select topic first"}
                        disabled={!topicId || loadingSubTopics}
                        aria-invalid={(showErrors && !!topicId && !subTopicValue.trim()) || undefined}
                        className={cn(fieldBase, fieldBorder(showErrors && !!topicId && !subTopicValue.trim()), "h-11")}
                      />
                      {loadingSubTopics && (
                        <Loader2 className="absolute right-3.5 top-1/2 size-4 -translate-y-1/2 animate-spin text-[var(--tc-subtle)]" />
                      )}
                    </div>
                  )}
                  <FieldError show={showErrors && !!topicId && !subTopicValue.trim()}>Add a sub-topic</FieldError>
                </div>
              </div>
            </FormSection>

            {/* Step 2: Lesson Content */}
            <FormSection
              step={2}
              title="Lesson content"
              description="What students will learn and how"
              icon={PenLine}
              done={step2Done}
            >
              <div className="space-y-1.5">
                <div className="flex items-end justify-between">
                  <FieldLabel required htmlFor="sl-aim">Aim & objectives</FieldLabel>
                  <span className="tc-num text-[11px] text-[var(--tc-subtle)]">{aim.length}</span>
                </div>
                <textarea
                  id="sl-aim"
                  rows={3}
                  value={aim}
                  onChange={(e) => setAim(e.target.value)}
                  aria-invalid={(showErrors && !aim.trim()) || undefined}
                  placeholder="e.g. Students will understand the role of photosynthesis in plant nutrition…"
                  className={cn(fieldBase, fieldBorder(showErrors && !aim.trim()), "resize-none py-3 leading-relaxed")}
                />
                <FieldError show={showErrors && !aim.trim()}>Describe the aim of this lesson</FieldError>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-end justify-between">
                  <FieldLabel required htmlFor="sl-description">Lesson description</FieldLabel>
                  <span className="tc-num text-[11px] text-[var(--tc-subtle)]">{description.length}</span>
                </div>
                <textarea
                  id="sl-description"
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  aria-invalid={(showErrors && !description.trim()) || undefined}
                  placeholder="Provide a detailed overview of lesson content, activities, and expected outcomes…"
                  className={cn(fieldBase, fieldBorder(showErrors && !description.trim()), "resize-y py-3 leading-relaxed")}
                />
                <FieldError show={showErrors && !description.trim()}>Add a short description</FieldError>
              </div>
            </FormSection>

            {/* Step 3: Media Files */}
            <FormSection
              step={3}
              title="Materials"
              description="Videos, audio, images, PDFs and documents"
              icon={FolderOpen}
              done={step3Done}
              optional
              aside={uploadFiles.length > 1 ? <span className="hidden text-[11.5px] text-[var(--tc-subtle)] sm:inline">Drag or use arrows to reorder</span> : undefined}
            >
              {/* Drop Zone */}
              <div
                onDragOver={handleDZDragOver}
                onDragLeave={handleDZDragLeave}
                onDrop={handleDZDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                aria-label="Upload lesson materials"
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), fileInputRef.current?.click())}
                className={cn(
                  "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-4 py-8 outline-none transition-all focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:py-10",
                  isDraggingOver
                    ? "border-[var(--tc-brand)] bg-[var(--tc-brand-soft)]"
                    : "border-[var(--tc-line-strong)] bg-[var(--tc-sunken)] hover:border-[var(--tc-brand)]/40 hover:bg-[var(--tc-brand-softer)]",
                )}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  accept="video/*,audio/*,image/*,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  onChange={(e) => {
                    if (e.target.files?.length) {
                      processFiles(e.target.files);
                      e.target.value = "";
                    }
                  }}
                />
                <motion.span
                  animate={isDraggingOver ? { scale: 1.08, y: -2 } : { scale: 1, y: 0 }}
                  className={cn(
                    "flex size-12 items-center justify-center rounded-2xl transition-colors",
                    isDraggingOver ? "bg-[var(--tc-brand)] text-white" : "bg-white text-[var(--tc-brand)] shadow-[var(--tc-shadow-sm)]",
                  )}
                >
                  <Upload className="size-5" />
                </motion.span>
                <div className="text-center">
                  <p className="text-[13.5px] font-semibold text-[var(--tc-ink)]">
                    {isDraggingOver ? "Drop files to upload" : "Click to upload or drag and drop"}
                  </p>
                  <p className="mt-0.5 text-[12px] text-[var(--tc-subtle)]">Video, audio, images, PDF, Word, PowerPoint</p>
                </div>
              </div>

              {/* File List */}
              {uploadFiles.length > 0 && (
                <div className="space-y-2" onDragEnd={() => { dragItemIdx.current = null; setDragTargetIdx(null); }}>
                  {uploadFiles.map((entry, idx) => (
                    <FileRow
                      key={entry.uid}
                      entry={entry}
                      index={idx}
                      total={uploadFiles.length}
                      onRemove={handleRemove}
                      onRetry={handleRetry}
                      onMove={moveFile}
                      onDragStart={handleRowDragStart}
                      onDragOver={handleRowDragOver}
                      onDrop={handleRowDrop}
                      isDragTarget={dragTargetIdx === idx}
                    />
                  ))}
                </div>
              )}

              {/* Status Banner */}
              {uploadFiles.length > 0 && (
                <div
                  role="status"
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-medium",
                    allUploaded && "border-emerald-200 bg-emerald-50 text-emerald-700",
                    isUploading && "border-[var(--tc-brand)]/20 bg-[var(--tc-brand-softer)] text-[var(--tc-brand)]",
                    !allUploaded && !isUploading && "border-amber-200 bg-amber-50 text-amber-800",
                  )}
                >
                  {allUploaded && <CheckCircle2 className="size-4 shrink-0" />}
                  {isUploading && <Loader2 className="size-4 shrink-0 animate-spin" />}
                  {!allUploaded && !isUploading && <AlertCircle className="size-4 shrink-0" />}
                  {allUploaded && `${uploadFiles.length} file${uploadFiles.length > 1 ? "s" : ""} ready`}
                  {isUploading && `Uploading ${inFlightCount} of ${uploadFiles.length}…`}
                  {!allUploaded && !isUploading && "Some files failed. Retry or remove them."}
                </div>
              )}

              {/* AI Material Request */}
              <div className="relative overflow-hidden rounded-2xl border border-[var(--tc-brand)]/15 bg-gradient-to-br from-[var(--tc-brand-softer)] to-white p-4">
                <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-[var(--tc-accent)]/10 blur-2xl" />
                <div className="relative space-y-4">
                  <div className="flex items-center gap-3">
                    <span className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-xl",
                      aiChecking ? "bg-[var(--tc-sunken)] text-[var(--tc-subtle)]" : "bg-[var(--tc-brand)] text-[var(--tc-accent)]",
                    )}>
                      {aiChecking ? <Loader2 className="size-5 animate-spin" /> : <Sparkles className="size-5" />}
                    </span>
                    <div>
                      <h3 className="text-[13.5px] font-semibold text-[var(--tc-ink)]">Generated learning materials</h3>
                      <p className="text-[12px] text-[var(--tc-subtle)]">Have the system create visuals that help students grasp this topic.</p>
                    </div>
                  </div>

                  {aiFeatureEnabled === false && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
                      Automatic material generation is not enabled for your school. Ask your administrator to enable it.
                    </p>
                  )}

                  {aiFeatureEnabled === null && aiChecking && (
                    <p className="flex items-center gap-1.5 text-[12px] text-[var(--tc-subtle)]">
                      <Loader2 className="size-3.5 animate-spin" />
                      Checking availability…
                    </p>
                  )}

                  {/* Material type selection — always visible */}
                  <div className={cn("grid grid-cols-2 gap-2", aiFeatureEnabled === false && "pointer-events-none select-none opacity-50")}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={shouldGenerateImage}
                      onClick={() => setShouldGenerateImage((prev) => !prev)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-3 text-left outline-none transition-all focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                        shouldGenerateImage
                          ? "border-[var(--tc-brand)]/40 bg-white ring-2 ring-[var(--tc-brand)]/10"
                          : "border-[var(--tc-line)] bg-white hover:border-[var(--tc-brand)]/30",
                      )}
                    >
                      <span className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                        shouldGenerateImage ? "border-[var(--tc-brand)] bg-[var(--tc-brand)]" : "border-[var(--tc-line-strong)] bg-white",
                      )}>
                        {shouldGenerateImage && <Check className="size-3.5 text-white" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-[var(--tc-ink)]">Images</span>
                        <span className="block truncate text-[11px] text-[var(--tc-subtle)]">Diagrams & illustrations</span>
                      </span>
                    </button>

                    <div
                      className="flex cursor-not-allowed select-none items-center gap-3 rounded-xl border border-[var(--tc-line)] bg-[var(--tc-sunken)] p-3 text-left opacity-60"
                      aria-disabled="true"
                      title="Video materials are not available yet"
                    >
                      <span className="size-5 shrink-0 rounded-md border-2 border-[var(--tc-line-strong)] bg-white" />
                      <span className="min-w-0">
                        <span className="block text-[13px] font-semibold text-[var(--tc-muted)]">Videos</span>
                        <span className="block truncate text-[11px] text-[var(--tc-subtle)]">Coming soon</span>
                      </span>
                    </div>
                  </div>

                  {shouldGenerateImage && (
                    <div className={cn("space-y-4", aiFeatureEnabled === false && "pointer-events-none select-none opacity-50")}>
                      <div className="space-y-1.5">
                        <FieldLabel optional htmlFor="sl-ai-words">Describe the materials you want</FieldLabel>
                        <textarea
                          id="sl-ai-words"
                          rows={3}
                          value={imageMaterialWords}
                          onChange={(e) => setImageMaterialWords(e.target.value.slice(0, 2000))}
                          placeholder="e.g. A labelled diagram of the water cycle, a cross-section of a plant leaf, and a 3D illustration of the solar system…"
                          className={cn(fieldBase, fieldBorder(), "resize-none py-2.5 text-[12.5px]")}
                        />
                        <p className={cn("tc-num text-right text-[11px]", imageMaterialWords.length > 2000 ? "text-rose-500" : "text-[var(--tc-subtle)]")}>
                          {imageMaterialWords.length}/2000
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-4">
                        <div className="space-y-1.5">
                          <FieldLabel>Number of images</FieldLabel>
                          <div className="inline-flex items-center rounded-xl border border-[var(--tc-line-strong)] bg-white p-1">
                            <button
                              type="button"
                              onClick={() => setImageCountSafe(imageCount - 1)}
                              disabled={imageCount <= 1}
                              aria-label="Fewer images"
                              className="flex size-8 items-center justify-center rounded-lg text-lg font-semibold text-[var(--tc-brand)] hover:bg-[var(--tc-brand-soft)] disabled:opacity-30"
                            >
                              −
                            </button>
                            <span className="tc-num w-9 text-center text-sm font-semibold text-[var(--tc-ink)]" aria-live="polite">{imageCount}</span>
                            <button
                              type="button"
                              onClick={() => setImageCountSafe(imageCount + 1)}
                              disabled={imageCount >= 5}
                              aria-label="More images"
                              className="flex size-8 items-center justify-center rounded-lg text-lg font-semibold text-[var(--tc-brand)] hover:bg-[var(--tc-brand-soft)] disabled:opacity-30"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <p className="flex min-w-[160px] flex-1 items-center gap-1.5 text-[11.5px] text-[var(--tc-subtle)]">
                          <Info className="size-3.5 shrink-0" />
                          {submittedLesson
                            ? "Request sent — track its status below."
                            : "Ships with your submission. Generated after approval, then added to this lesson's media."}
                        </p>
                      </div>

                      {!aiRequestValid && (
                        <p className="flex items-center gap-1.5 text-[12px] text-rose-600">
                          <AlertCircle className="size-3.5 shrink-0" />
                          {imageCount < 1 || imageCount > 5
                            ? "Number of images must be between 1 and 5."
                            : "Keep the description under 2000 characters."}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </FormSection>

            {/* Step 4: Schedule & Duration */}
            <FormSection step={4} title="Schedule & duration" description="When students can access it, and for how long" icon={Clock} optional done={!!scheduledDate}>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {/* Date */}
                <div className="space-y-1.5">
                  <FieldLabel>
                    <CalendarIcon className="size-3.5 text-[var(--tc-subtle)]" />
                    Class date
                  </FieldLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <button type="button" className={cn(fieldBase, fieldBorder(), "flex h-11 items-center justify-between gap-2 text-left")}>
                        <span className={cn("truncate", !scheduledDate && "text-[var(--tc-subtle)]")}>
                          {scheduledDate ? new Date(scheduledDate).toLocaleDateString("en-US", {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          }) : "Select date"}
                        </span>
                        <CalendarIcon className="size-4 shrink-0 text-[var(--tc-subtle)]" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto rounded-xl p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={scheduledDate ? new Date(scheduledDate) : undefined}
                        onSelect={(date) => setScheduledDate(date?.toISOString() ?? "")}
                        initialFocus
                        captionLayout="dropdown"
                        fromYear={2020}
                        toYear={new Date().getFullYear()}
                      />
                    </PopoverContent>
                  </Popover>
                </div>

                {/* Time */}
                <div className="space-y-1.5">
                  <FieldLabel htmlFor="sl-time">
                    <Clock className="size-3.5 text-[var(--tc-subtle)]" />
                    Start time
                  </FieldLabel>
                  <input
                    id="sl-time"
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    disabled={!scheduledDate}
                    title={!scheduledDate ? "Pick a date first" : undefined}
                    className={cn(fieldBase, fieldBorder(), "h-11")}
                  />
                </div>

                {/* Duration */}
                <div className="space-y-1.5">
                  <FieldLabel htmlFor="sl-duration">
                    <Timer className="size-3.5 text-[var(--tc-subtle)]" />
                    Duration (minutes)
                  </FieldLabel>
                  <input
                    id="sl-duration"
                    type="number"
                    inputMode="numeric"
                    value={durationMinutes}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (v === "" || (Number(v) > 0 && Number(v) <= 480)) setDurationMinutes(v);
                    }}
                    placeholder="e.g. 60"
                    min={1}
                    max={480}
                    className={cn(fieldBase, fieldBorder(), "h-11")}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11.5px] text-[var(--tc-subtle)]">Quick duration:</span>
                {[30, 40, 45, 60, 90].map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={durationMinutes === String(m)}
                    onClick={() => setDurationMinutes(String(m))}
                    className={cn(
                      "tc-num h-7 rounded-full border px-2.5 text-[12px] font-semibold transition-colors",
                      durationMinutes === String(m)
                        ? "border-[var(--tc-brand)] bg-[var(--tc-brand)] text-white"
                        : "border-[var(--tc-line)] bg-white text-[var(--tc-muted)] hover:border-[var(--tc-brand)]/30 hover:text-[var(--tc-brand)]",
                    )}
                  >
                    {m} min
                  </button>
                ))}
              </div>

              {scheduledDate && scheduledTime && (
                <p className="flex items-center gap-1.5 rounded-xl bg-[var(--tc-brand-softer)] px-3 py-2 text-[12.5px] font-medium text-[var(--tc-brand)]">
                  <Clock className="size-3.5" />
                  Scheduled for{" "}
                  {new Date(`${normalizeDateInput(scheduledDate)}T${scheduledTime}`).toLocaleString("en-US", {
                    weekday: "short", month: "short", day: "numeric",
                    year: "numeric", hour: "2-digit", minute: "2-digit",
                  })}
                  {durationMinutes && ` · ${durationMinutes} min`}
                </p>
              )}
            </FormSection>

            {/* Tablet action row (desktop uses the sticky checklist; phones the bottom bar) */}
            <div className="tc-card hidden items-center justify-between gap-3 p-3.5 sm:flex lg:hidden">
              <p className="text-[12.5px] text-[var(--tc-muted)]">{statusMessage}</p>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => navigate(-1)} disabled={busy} className="h-11 rounded-xl px-4 text-[13px] font-semibold text-[var(--tc-muted)] hover:bg-[var(--tc-sunken)]">
                  Cancel
                </button>
                {saveDraftButton()}
                {submitButton()}
              </div>
            </div>
          </div>

          {/* ── Sticky checklist (desktop) ── */}
          <aside className="hidden space-y-3 lg:sticky lg:top-20 lg:block" aria-label="Submission checklist">
            <div className="tc-card overflow-hidden">
              <div className="border-b border-[var(--tc-line)] p-4">
                <div className="flex items-baseline justify-between">
                  <h2 className="tc-display text-[15px] font-semibold text-[var(--tc-ink)]">Checklist</h2>
                  <span className="tc-num text-[12px] font-semibold text-[var(--tc-brand)]">{requiredDone}/3 required</span>
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--tc-brand-soft)]">
                  <motion.div
                    animate={{ width: `${readiness}%` }}
                    transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                    className={cn("h-full rounded-full", readiness === 100 ? "bg-emerald-500" : "bg-[var(--tc-brand)]")}
                  />
                </div>
              </div>

              <ul className="space-y-0.5 p-2">
                {checklist.map((item) => (
                  <li key={item.label} className="flex items-start gap-2.5 rounded-lg px-2 py-2">
                    <span
                      className={cn(
                        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full",
                        item.state === "done" && "bg-emerald-500 text-white",
                        item.state === "todo" && "border-2 border-[var(--tc-line-strong)]",
                        item.state === "optional" && "border-2 border-dashed border-[var(--tc-line-strong)]",
                        item.state === "warn" && "bg-amber-100 text-amber-700",
                        item.state === "busy" && "text-[var(--tc-brand)]",
                      )}
                    >
                      {item.state === "done" && <Check className="size-3" />}
                      {item.state === "warn" && <AlertCircle className="size-3.5" />}
                      {item.state === "busy" && <Loader2 className="size-4 animate-spin" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-[var(--tc-ink)]">{item.label}</span>
                      <span className="block truncate text-[11.5px] text-[var(--tc-subtle)]">{item.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>

              <div className="space-y-2 border-t border-[var(--tc-line)] p-3">
                {quizChip}
                <p className={cn("px-1 text-[12px]", canSubmit ? "font-medium text-emerald-700" : "text-[var(--tc-muted)]")}>{statusMessage}</p>
                {submitButton("w-full")}
                <div className="flex gap-2">
                  {saveDraftButton("flex-1")}
                  <button
                    type="button"
                    onClick={() => navigate(-1)}
                    disabled={busy}
                    className="h-11 rounded-xl px-4 text-[13px] font-semibold text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-sunken)]"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile bottom bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 space-y-2 border-t border-[var(--tc-line)] bg-white/95 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur sm:hidden">
        <div className="flex items-center gap-2">
          <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--tc-brand-soft)]">
            <div className={cn("h-full rounded-full transition-all", readiness === 100 ? "bg-emerald-500" : "bg-[var(--tc-brand)]")} style={{ width: `${readiness}%` }} />
          </div>
          <span className="tc-num text-[11px] font-semibold text-[var(--tc-muted)]">{requiredDone}/3</span>
        </div>
        {quizChip}
        <div className="flex gap-2">
          {saveDraftButton("flex-1 h-12")}
          {submitButton("flex-[2] h-12")}
        </div>
      </div>

      {/* Quiz Modal */}
      <SetQuestionsModal
        open={showQuizModal}
        mode={quizModalMode}
        subjectLabel={subjectLabel}
        classroomLabel={classroomLabel}
        onSkip={() => handleConfirmSubmit(null)}
        onConfirm={(id) => {
          setAttachedQuizId(id);
          setShowQuizModal(false);
          toast.success(quizModalMode === "submit" ? "Quiz attached — press “Submit with quiz” to send" : "Quiz attached");
        }}
        onDismiss={() => setShowQuizModal(false)}
        isSubmitting={isSubmitting}
      />

      {/* AI Materials Status Screen */}
      <Dialog open={!!submittedLesson} onOpenChange={(o) => !o && handleCloseStatus()}>
        <DialogContent className="flex max-h-[85vh] max-w-lg flex-col gap-0 overflow-hidden rounded-2xl p-0" showCloseButton={false}>
          <div className="tc-hero relative shrink-0 px-5 py-4 text-white">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-white/15 text-[var(--tc-accent)]">
                <Sparkles className="size-5" />
              </span>
              <div>
                <DialogTitle className="text-[15px] font-semibold text-white">Materials</DialogTitle>
                <DialogDescription className="text-xs text-white/70">
                  {submittedLesson?.status === "Approved" ? "Lesson published — generating your images" : "Lesson submitted — tracking your request"}
                </DialogDescription>
              </div>
            </div>
          </div>

          <div className="space-y-4 overflow-y-auto p-5">
            <div className="flex items-center gap-3 rounded-xl border border-[var(--tc-brand)]/15 bg-[var(--tc-brand-softer)] p-3">
              {isGeneratingStatus(genStatus) ? (
                <Loader2 className="size-5 shrink-0 animate-spin text-[var(--tc-brand)]" />
              ) : genStatus === "Failed" ? (
                <AlertCircle className="size-5 shrink-0 text-rose-500" />
              ) : genStatus === "Completed" ? (
                <CheckCircle2 className="size-5 shrink-0 text-emerald-500" />
              ) : (
                <Loader2 className="size-5 shrink-0 animate-spin text-[var(--tc-brand)]" />
              )}
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[var(--tc-ink)]">
                  {genStatus === "Failed" ? "Generation failed" : genStatus === "Completed" ? "Images ready" : "Generating your images…"}
                </p>
                <p className="text-[12px] text-[var(--tc-muted)]">
                  {submittedLesson?.status === "PendingApproval"
                    ? "Your lesson is awaiting approval. Images will be generated once the lesson is approved."
                    : genStatus === "Completed"
                      ? "The generated images have been added to your lesson's media."
                      : "This usually takes a few minutes. You can leave and check back on the lesson."}
                </p>
              </div>
            </div>

            {genStatus === "Failed" && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[12px] text-rose-700">
                Something went wrong while generating the images. You can retry from the lesson page.
              </p>
            )}

            {genImages.length > 0 && (
              <div>
                <p className="tc-eyebrow mb-2">Generated images</p>
                {genImagesLoading ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {Array.from({ length: 3 }, (_, i) => <div key={i} className="tc-skeleton h-24 rounded-xl" />)}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {genImages.map((img) => (
                      <figure key={img.id} className="overflow-hidden rounded-xl border border-[var(--tc-line)] bg-white">
                        <img src={img.imageUrl} alt={img.promptText} className="h-24 w-full object-cover" />
                        <figcaption className="line-clamp-2 px-2 py-1.5 text-[10.5px] text-[var(--tc-muted)]">{img.promptText}</figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1 sm:flex-row">
              <button
                type="button"
                onClick={goScheduleLiveClass}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--tc-brand)]/30 px-4 py-3 text-[13px] font-semibold text-[var(--tc-brand)] transition-colors hover:bg-[var(--tc-brand-softer)]"
              >
                <CalendarIcon className="size-4" /> Schedule a live class
              </button>
              <button
                type="button"
                onClick={handleCloseStatus}
                className="flex-1 rounded-xl bg-[var(--tc-brand)] px-4 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--tc-brand-hover)]"
              >
                Go to my lessons
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Plain-submit success: offer to schedule a Live Class right away */}
      <Dialog
        open={!!schedulePrompt}
        onOpenChange={(o) => {
          if (!o) {
            setSchedulePrompt(null);
            navigate("/teacher/my-lessons", { replace: true });
          }
        }}
      >
        <DialogContent className="max-w-md rounded-2xl p-6 text-center" showCloseButton={false}>
          <motion.span
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 22 }}
            className="mx-auto mb-2 flex size-16 items-center justify-center rounded-2xl bg-emerald-50"
          >
            <CheckCircle2 className="size-8 text-emerald-600" />
          </motion.span>
          <DialogTitle className="tc-display text-lg font-semibold text-[var(--tc-ink)]">
            {schedulePrompt?.status === "Approved" ? "Lesson published" : "Lesson submitted for approval"}
          </DialogTitle>
          <DialogDescription className="mb-4 text-[13px] text-[var(--tc-muted)]">
            Want to run this as a real-time Live Class with a few students?
          </DialogDescription>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={goScheduleLiveClass}
              className="flex items-center justify-center gap-2 rounded-xl bg-[var(--tc-brand)] px-4 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--tc-brand-hover)]"
            >
              <CalendarIcon className="size-4" /> Schedule a live class
            </button>
            <button
              type="button"
              onClick={() => {
                setSchedulePrompt(null);
                navigate("/teacher/my-lessons", { replace: true });
              }}
              className="rounded-xl px-4 py-3 text-[13px] font-semibold text-[var(--tc-muted)] transition-colors hover:bg-[var(--tc-sunken)]"
            >
              Go to my lessons
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};

function isGeneratingStatus(status: string | null): boolean {
  if (!status) return true;
  const s = status.toLowerCase();
  return s !== "completed" && s !== "failed" && s !== "error";
}

export default SubmitLesson;
