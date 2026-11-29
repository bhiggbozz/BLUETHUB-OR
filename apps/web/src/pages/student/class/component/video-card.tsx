import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import toast from "react-hot-toast";
import {
  CalendarDays,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  File,
  FileImage,
  FileText,
  FileVideo,
  ListChecks,
  Loader2,
  Paperclip,
  Play,
  Radio,
  UserRound,
} from "lucide-react";
import quizService from "@/services/quiz";
import type { StudentPublishedLesson } from "@/services/student";
import { cn } from "@/lib/utils";
import { quick } from "@/utils/motion";
import { subjectHue, subjectIcon } from "../../component/ui/subject-visual";

interface VideoLessonCardProps {
  lesson: StudentPublishedLesson;
  /** True when the dashboard summary lists this lesson as not yet watched. */
  unwatched?: boolean;
}

type Media = NonNullable<StudentPublishedLesson["media"]>[number];

function fileKind(media: Media): { icon: React.ElementType; tint: string; label: string } {
  const ext = (media.fileExtension ?? media.mediaType ?? "").toLowerCase();
  if (ext.includes("pdf")) return { icon: FileText, tint: "bg-rose-50 text-rose-500", label: "PDF" };
  if (/(mp4|mov|avi|webm|video)/.test(ext)) return { icon: FileVideo, tint: "bg-violet-50 text-violet-500", label: "Video" };
  if (/(jpg|jpeg|png|webp|gif|image)/.test(ext)) return { icon: FileImage, tint: "bg-sky-50 text-sky-500", label: "Image" };
  if (/(doc|note|txt)/.test(ext)) return { icon: FileText, tint: "bg-amber-50 text-amber-600", label: "Document" };
  return { icon: File, tint: "bg-slate-100 text-slate-500", label: "File" };
}

function formatBytes(bytes?: number) {
  if (!bytes || bytes <= 0) return null;
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

const VideoLessonCard = ({ lesson, unwatched }: VideoLessonCardProps) => {
  const [showMedia, setShowMedia] = useState(false);
  const [quizMeta, setQuizMeta] = useState<{ questionCount: number; timeLimitMinutes: number | null } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const mediaFiles = useMemo(
    () => [...(lesson.media ?? [])].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)),
    [lesson.media]
  );

  useEffect(() => {
    if (!lesson.quizCode) {
      setQuizMeta(null);
      return;
    }
    let cancelled = false;
    quizService
      .getStudentQuizDisplayByCode(lesson.quizCode)
      .then((res) => {
        const data = res.data?.data;
        if (!cancelled && data) setQuizMeta({ questionCount: data.totalQuestions, timeLimitMinutes: data.config.timeLimitMinutes });
      })
      .catch(() => {
        if (!cancelled) setQuizMeta(null);
      });
    return () => {
      cancelled = true;
    };
  }, [lesson.quizCode]);

  const handleDownload = async (media: Media) => {
    const id = media.mediaId ?? media.mediaName;
    if (downloadingId === id) return;
    setDownloadingId(id);
    try {
      const res = await fetch(media.url);
      if (!res.ok) throw new Error("Download failed");
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = media.mediaName || "lesson-media";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Failed to download media:", err);
      toast.error(`Couldn't download ${media.mediaName}. Try opening it instead.`);
    } finally {
      setDownloadingId(null);
    }
  };

  const published = lesson.approvedAt || lesson.createdAt;
  const publishedLabel = published
    ? new Date(published).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
    : null;
  const title = lesson.subTopic || lesson.topicName;
  const SubjectIcon = subjectIcon(lesson.subjectName ?? "", "");
  const description = (lesson.description || lesson.aim || "").replace(/\\\(/g, "$").replace(/\\\)/g, "$");

  return (
    <article className="st-card overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:p-5">
        {/* Thumbnail: subject colour + icon, so lessons are recognisable at a glance */}
        <Link
          to={`/student/recorded-class/${lesson.id}/watch`}
          state={{ lesson }}
          aria-label={`Watch ${title}`}
          className={cn(
            "group/thumb relative flex h-36 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br text-white sm:h-auto sm:min-h-32 sm:w-44",
            subjectHue(lesson.subjectId)
          )}
        >
          <SubjectIcon className="absolute -right-3 -bottom-3 size-24 opacity-15" strokeWidth={1.5} />
          <span className="flex size-12 items-center justify-center rounded-full bg-white/25 ring-1 ring-white/40 backdrop-blur-sm transition-transform duration-200 group-hover/thumb:scale-110">
            <Play className="ml-0.5 size-5 fill-white" />
          </span>
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 text-[10.5px] font-medium backdrop-blur-sm">
            <Paperclip className="size-3" />
            {lesson.mediaCount} file{lesson.mediaCount === 1 ? "" : "s"}
          </span>
        </Link>

        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {unwatched && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--st-brand-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--st-brand-ink)]">
                <span className="size-1.5 rounded-full bg-[#4F61E8]" />
                Not watched yet
              </span>
            )}
            {lesson.deliveryMode === "Live" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10.5px] font-semibold text-rose-600">
                <Radio className="size-3" />
                Live session
              </span>
            )}
            {lesson.quizCode && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700">
                <ListChecks className="size-3" />
                {quizMeta
                  ? `Quiz · ${quizMeta.questionCount} question${quizMeta.questionCount === 1 ? "" : "s"}${quizMeta.timeLimitMinutes ? ` · ${quizMeta.timeLimitMinutes} min` : ""}`
                  : "Quiz attached"}
              </span>
            )}
          </div>

          {lesson.subTopic && <p className="truncate text-xs font-medium text-[var(--st-brand-fg)]">{lesson.topicName}</p>}
          <h3 className="text-[15px] font-semibold leading-snug text-[var(--st-text)] first-letter:uppercase">{title}</h3>
          {description && (
            <div className="mt-1 line-clamp-2 text-sm leading-relaxed text-[var(--st-muted)] [&_p]:inline">
              <ReactMarkdown remarkPlugins={[remarkMath]} rehypePlugins={[rehypeKatex]}>
                {description}
              </ReactMarkdown>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--st-subtle)]">
            {lesson.teacherName && (
              <span className="inline-flex items-center gap-1">
                <UserRound className="size-3.5" />
                {lesson.teacherName}
              </span>
            )}
            {publishedLabel && (
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="size-3.5" />
                {publishedLabel}
              </span>
            )}
            {lesson.durationMinutes ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" />
                {lesson.durationMinutes} min
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--st-line)] bg-[var(--st-sunken)] px-4 py-3 sm:px-5">
        <Link
          to={`/student/recorded-class/${lesson.id}/watch`}
          state={{ lesson }}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#4F61E8] px-4 text-sm font-semibold text-white shadow-[0_8px_18px_-10px_rgba(79,97,232,0.9)] transition-colors hover:bg-[#3246C5]"
        >
          <Play className="size-3.5 fill-white" />
          Watch
        </Link>
        {lesson.quizCode && (
          <Link
            to={`/student/quiz/${lesson.quizCode}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-200 bg-white px-3.5 text-sm font-semibold text-amber-700 transition-colors hover:bg-amber-50"
          >
            <ListChecks className="size-4" />
            Take quiz
          </Link>
        )}
        <button
          type="button"
          onClick={() => setShowMedia((v) => !v)}
          aria-expanded={showMedia}
          className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-[var(--st-muted)] transition-colors hover:bg-white hover:text-[var(--st-text)]"
        >
          <Paperclip className="size-4" />
          Materials ({mediaFiles.length})
          <ChevronDown className={cn("size-4 transition-transform", showMedia && "rotate-180")} />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {showMedia && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={quick} className="overflow-hidden">
            <div className="border-t border-[var(--st-line)] p-3 sm:p-4">
              {mediaFiles.length === 0 ? (
                <p className="rounded-xl bg-[var(--st-sunken)] px-3 py-5 text-center text-sm text-[var(--st-subtle)]">No files are attached to this lesson.</p>
              ) : (
                <ul className="space-y-1.5">
                  {mediaFiles.map((media, index) => {
                    const id = media.mediaId ?? media.mediaName;
                    const kind = fileKind(media);
                    const size = formatBytes(media.fileSizeBytes);
                    const busy = downloadingId === id;
                    return (
                      <li key={id ?? index} className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-[var(--st-sunken)]">
                        <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", kind.tint)}>
                          <kind.icon className="size-[18px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-[var(--st-text)]">{media.mediaName}</p>
                          <p className="text-[11px] text-[var(--st-subtle)]">
                            {kind.label}
                            {size && ` · ${size}`}
                          </p>
                        </div>
                        <a
                          href={media.url}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Open ${media.mediaName} in a new tab`}
                          className="flex size-9 items-center justify-center rounded-lg text-[var(--st-subtle)] transition-colors hover:bg-white hover:text-[var(--st-brand-fg)]"
                        >
                          <ExternalLink className="size-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDownload(media)}
                          disabled={busy}
                          aria-label={`Download ${media.mediaName}`}
                          className="flex size-9 items-center justify-center rounded-lg text-[var(--st-subtle)] transition-colors hover:bg-white hover:text-[var(--st-brand-fg)] disabled:opacity-60"
                        >
                          {busy ? <Loader2 className="size-4 animate-spin text-[var(--st-brand-fg)]" /> : <Download className="size-4" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </article>
  );
};

export default VideoLessonCard;
