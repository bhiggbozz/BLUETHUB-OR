import { Download, Eye, FileText, ImageIcon, PlayCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StudentLessonMedia } from "@/services/student";

type MediaKind = "pdf" | "image" | "video" | "document";

function formatFileSize(bytes?: number) {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return null;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function getMediaKind(media: StudentLessonMedia): MediaKind {
  const ext = media.fileExtension?.toLowerCase().replace(/^\./, "") ?? "";
  if (media.mediaType === "Image" || ["jpg", "jpeg", "png", "gif", "webp", "svg"].includes(ext)) return "image";
  if (media.mediaType === "Video" || ["mp4", "mov", "webm", "avi", "mkv"].includes(ext)) return "video";
  if (ext === "pdf") return "pdf";
  return "document";
}

const KIND: Record<MediaKind, { label: string; tile: string; icon: React.ElementType; action: string; actionIcon: React.ElementType }> = {
  pdf: { label: "PDF", tile: "bg-rose-50 text-rose-500", icon: FileText, action: "Open", actionIcon: Eye },
  document: { label: "Document", tile: "bg-amber-50 text-amber-600", icon: FileText, action: "Download", actionIcon: Download },
  image: { label: "Image", tile: "bg-sky-50 text-sky-500", icon: ImageIcon, action: "View", actionIcon: Eye },
  video: { label: "Video", tile: "bg-violet-50 text-violet-500", icon: PlayCircle, action: "Play", actionIcon: PlayCircle },
};

// Uploads are often stored as "<uuid>.<ext>", which means nothing to a student.
const STORAGE_KEY_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\.\w+)?$/i;

/** One study file with an action that opens it in a new tab. */
function MediaRow({ media, index }: { media: StudentLessonMedia; index: number }) {
  const kind = getMediaKind(media);
  const meta = KIND[kind];
  const title = media.mediaName && !STORAGE_KEY_NAME.test(media.mediaName) ? media.mediaName : `${meta.label} ${index}`;
  const size = formatFileSize(media.fileSizeBytes);

  return (
    <li className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-[var(--st-sunken)]">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", meta.tile)}>
        <meta.icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-[var(--st-text)]">{title}</p>
        <p className="text-[11px] text-[var(--st-subtle)]">
          {meta.label}
          {media.fileExtension && ` · ${media.fileExtension.replace(/^\./, "").toUpperCase()}`}
          {size && ` · ${size}`}
        </p>
      </div>
      <a
        href={media.url}
        target="_blank"
        rel="noreferrer"
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--st-line)] bg-white px-3 text-xs font-semibold text-[var(--st-text)] transition-colors hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)]"
      >
        <meta.actionIcon className="size-3.5" />
        {meta.action}
      </a>
    </li>
  );
}

export default MediaRow;
