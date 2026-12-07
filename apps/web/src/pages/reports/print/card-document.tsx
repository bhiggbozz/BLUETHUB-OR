import { QRCodeCanvas } from "qrcode.react";
import type { CardPrintDto } from "@/services/report-card";
import { parseTemplateOptions } from "../shared";

const ORDINAL_SUFFIX = (n: number) => {
  if (n % 100 >= 11 && n % 100 <= 13) return "th";
  switch (n % 10) {
    case 1:
      return "st";
    case 2:
      return "nd";
    case 3:
      return "rd";
    default:
      return "th";
  }
};

const formatDate = (iso: string | null) => {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
  } catch {
    return null;
  }
};

const gradeColor = (g: string, bw: boolean) =>
  bw ? "#374151" : g === "A" ? "#1E7D42" : g === "B" ? "#A33B20" : g === "C" ? "#B45309" : "#B91C1C";

/** The real, data-driven report card — same classic/modern/compact visual
 * language as settings.tsx's illustrative FullCardPreview, but reading a
 * live CardPrintDto. Pure presentational: no fetching, no page chrome. Used
 * by the single-card print page, the class bulk-print page, and (once built)
 * the student/parent "my report cards" view — so every surface renders a
 * published card identically. */
export function CardDocument({ card, verifyUrl }: { card: CardPrintDto; verifyUrl: string }) {
  const isCA = card.cardType === "CA";
  const templateKey = card.templateKey ?? "classic";
  const bw = !!parseTemplateOptions(card.templateOptions).bw;
  const accent = bw ? "#111827" : "#A33B20";

  const serif = templateKey === "classic";
  const roundedCards = templateKey === "modern";
  const dense = templateKey === "compact";

  const approvedAt = formatDate(card.approvedAt);
  const publishedAt = formatDate(card.publishedAt);
  const attendanceText = card.attendance.total > 0 ? `${card.attendance.present}/${card.attendance.total} days` : "Not recorded";

  return (
    <div
      className={`w-full max-w-2xl rounded-xl border bg-white p-6 text-sm text-gray-900 print:max-w-none print:rounded-none print:border-0 print:shadow-none ${
        serif ? "font-serif border-gray-300" : "border-gray-200"
      } ${dense ? "text-xs leading-snug" : ""}`}
      style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" } as React.CSSProperties}
    >
      <div
        className={`flex items-center justify-between gap-3 rounded-lg px-4 py-3 ${roundedCards ? "rounded-xl" : ""}`}
        style={{ backgroundColor: bw ? "#F3F4F6" : `${accent}14` }}
      >
        <div className="flex items-center gap-3">
          {card.school.logoUrl && <img src={card.school.logoUrl} alt="" className="size-10 shrink-0 rounded object-contain" />}
          <div>
            <p className="text-[11px] uppercase tracking-wide text-gray-500">{card.school.name}</p>
            <h3 className="font-bold" style={{ color: accent }}>
              {isCA ? "Continuous Assessment Report" : "Term Report Card"}
            </h3>
            {card.school.address && <p className="text-[10px] text-gray-400">{card.school.address}</p>}
          </div>
        </div>
        <div className="text-right text-[11px] text-gray-500">
          <p>{card.termName}</p>
          <p>{card.sessionName}</p>
        </div>
      </div>

      <div className={`mt-3 grid grid-cols-2 gap-2 text-xs ${serif ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        <div>
          <p className="text-gray-400">Student</p>
          <p className="font-semibold text-gray-900">{card.studentName}</p>
        </div>
        <div>
          <p className="text-gray-400">Class</p>
          <p className="font-semibold text-gray-900">{card.className}</p>
        </div>
        {/* Most Nigerian schools have dropped class position from report cards —
            kept here only for the Classic template, for schools that still want it.
            CA cards never show it — there's no class ranking before the exam exists. */}
        {!isCA && serif && card.showPosition && card.classPosition != null && (
          <div>
            <p className="text-gray-400">Position</p>
            <p className="font-semibold text-gray-900">
              {card.classPosition}
              {ORDINAL_SUFFIX(card.classPosition)}
              {card.classSize != null ? ` of ${card.classSize}` : ""}
            </p>
          </div>
        )}
        <div>
          <p className="text-gray-400">Attendance</p>
          <p className="font-semibold text-gray-900">{attendanceText}</p>
        </div>
      </div>

      <table className="mt-4 w-full border-collapse text-xs">
        <thead>
          <tr className={`text-left text-gray-500 ${serif ? "border-b border-gray-400" : "border-b border-gray-200"}`}>
            <th className="py-1.5 pr-2 font-semibold">Subject</th>
            {isCA ? (
              <th className="py-1.5 text-right font-semibold">CA Score</th>
            ) : (
              <>
                <th className="py-1.5 pr-2 text-right font-semibold">CA</th>
                <th className="py-1.5 pr-2 text-right font-semibold">Exam</th>
                <th className="py-1.5 pr-2 text-right font-semibold">Total</th>
                <th className="py-1.5 text-right font-semibold">Grade</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {card.subjects.map((s) => (
            <tr key={s.subject} className={roundedCards ? "odd:bg-gray-50" : "border-b border-gray-100"}>
              <td className="py-1.5 pr-2 text-gray-800">{s.subject}</td>
              {isCA ? (
                <td className="py-1.5 text-right font-semibold text-gray-900">{s.caMarks}</td>
              ) : (
                <>
                  <td className="py-1.5 pr-2 text-right text-gray-600">{s.caMarks}</td>
                  <td className="py-1.5 pr-2 text-right text-gray-600">
                    {s.examMissed ? <span className="italic text-gray-400">missed</span> : s.examMarks}
                  </td>
                  <td className="py-1.5 pr-2 text-right font-semibold text-gray-900">{s.total}</td>
                  <td className="py-1.5 text-right font-bold" style={{ color: gradeColor(s.grade, bw) }}>
                    {s.grade}
                  </td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!isCA && (
        <p className="mt-2 text-right text-xs text-gray-500">
          Average: <span className="font-semibold text-gray-900">{card.averageScore != null ? `${card.averageScore}%` : "—"}</span>
        </p>
      )}

      {!isCA && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-gray-700">Behaviour &amp; Attitude</p>
          <div className="mt-1.5 space-y-1">
            {card.behaviour.map((b) => (
              <div key={b.item} className="text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">{b.item}</span>
                  <span className="flex items-center gap-0.5">
                    {Array.from({ length: card.ratingMax }, (_, i) => i + 1).map((n) => (
                      <span
                        key={n}
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: b.rating != null && n <= b.rating ? accent : "#E5E7EB" }}
                      />
                    ))}
                  </span>
                </div>
                {b.comment && <p className="text-[11px] text-gray-500">{b.comment}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 space-y-2">
        {!isCA && (
          <div className="rounded-lg border border-dashed border-gray-300 p-2.5 text-xs text-gray-700">
            <span className="font-semibold text-gray-800">Class Teacher's Remark: </span>
            {card.classTeacherRemark || "—"}
          </div>
        )}
        {!isCA && card.headTeacherRemark && (
          <div className="rounded-lg border border-dashed border-gray-300 p-2.5 text-xs text-gray-700">
            <span className="font-semibold text-gray-800">Head Teacher's Remark: </span>
            {card.headTeacherRemark}
          </div>
        )}
        {card.additionalInfo && (
          <div className="rounded-lg border border-dashed border-gray-300 p-2.5 text-xs text-gray-700">
            <span className="font-semibold text-gray-800">Additional Information: </span>
            {card.additionalInfo}
          </div>
        )}
      </div>

      <div className="mt-4 flex items-end justify-between border-t border-gray-100 pt-3">
        <div className="text-[10px] text-gray-400">
          {card.approvedByName && (
            <p>
              Approved by {card.approvedByName}
              {approvedAt ? ` on ${approvedAt}` : ""}
            </p>
          )}
          {publishedAt && <p>Published on {publishedAt}</p>}
          <p>Status: {card.status}</p>
        </div>
        <div className="flex items-center gap-1.5 text-gray-500">
          <QRCodeCanvas value={verifyUrl} size={56} level="M" includeMargin marginSize={1} />
          <span className="max-w-[90px] text-[9px] leading-tight">Scan to verify authenticity</span>
        </div>
      </div>
    </div>
  );
}
