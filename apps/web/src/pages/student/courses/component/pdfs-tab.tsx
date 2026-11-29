import { useMemo, useState } from "react";
import { FileX2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, SkeletonRows } from "../../component/ui/primitives";
import type { SubjectData } from "../use-subject-data";
import MediaRow, { getMediaKind } from "./media-row";

type KindFilter = "all" | "pdf" | "image" | "video" | "document";

const FILTERS: { key: KindFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pdf", label: "PDFs" },
  { key: "video", label: "Videos" },
  { key: "image", label: "Images" },
  { key: "document", label: "Documents" },
];

/** Every file attached to this subject's lessons, grouped under the lesson it belongs to. */
function PdfsTab({ data }: { data: SubjectData }) {
  const { lessons, loading } = data;
  const [filter, setFilter] = useState<KindFilter>("all");

  const counts = useMemo(() => {
    const c: Record<KindFilter, number> = { all: 0, pdf: 0, image: 0, video: 0, document: 0 };
    for (const l of lessons) for (const m of l.media ?? []) {
      c.all++;
      c[getMediaKind(m)]++;
    }
    return c;
  }, [lessons]);

  const groups = useMemo(
    () =>
      lessons
        .map((lesson) => ({
          lesson,
          media: [...(lesson.media ?? [])]
            .filter((m) => filter === "all" || getMediaKind(m) === filter)
            .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)),
        }))
        .filter((g) => g.media.length > 0),
    [lessons, filter]
  );

  if (loading) {
    return (
      <div className="st-card p-5">
        <SkeletonRows rows={4} />
      </div>
    );
  }

  if (counts.all === 0) {
    return (
      <div className="st-card">
        <EmptyState icon={FileX2} title="No study materials yet" hint="PDFs, images and videos your teacher attaches to lessons will show up here." />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {FILTERS.filter((f) => f.key === "all" || counts[f.key] > 0).map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            aria-pressed={filter === f.key}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors",
              filter === f.key ? "bg-[#4F61E8] text-white" : "bg-white text-[var(--st-muted)] ring-1 ring-[var(--st-line)] hover:ring-[#4F61E8]/40"
            )}
          >
            {f.label}
            <span className="st-num opacity-70">{counts[f.key]}</span>
          </button>
        ))}
      </div>

      {groups.map(({ lesson, media }) => (
        <section key={lesson.id} className="st-card p-4 sm:p-5">
          <header className="mb-2 px-2">
            <p className="text-[11px] font-semibold text-[var(--st-brand-fg)]">{lesson.topicName}</p>
            <h3 className="text-sm font-semibold text-[var(--st-text)] first-letter:uppercase">{lesson.subTopic || lesson.aim || "Lesson"}</h3>
          </header>
          <ul className="space-y-1">
            {media.map((m, i) => (
              <MediaRow key={m.lessonContentId ?? m.mediaId ?? `${lesson.id}-${i}`} media={m} index={i + 1} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export default PdfsTab;
