import { useEffect, useState } from "react";
import { Eye, Loader2, Plus, QrCode, Trash2, Settings as SettingsIcon, Palette } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Switch,
  Textarea,
  toast,
} from "@bluethub/ui-kit";
import { useAuthContext } from "@/contexts/auth-context";
import {
  reportCardService,
  type GradeBandDto,
  type GradeBandInput,
} from "@/services/report-card";
import { getErrorMessage } from "@/utils/errors";
import { localData } from "@/utils";
import type { SchoolInfo } from "@/services";
import { useReportCardFeature } from "@/hooks/useReportCardFeature";
import { AccessDeniedCard, FeatureOffCard, parseTemplateOptions } from "./shared";

const TEMPLATES = [
  { key: "classic", label: "Classic", blurb: "Bordered table, serif headings — the traditional look." },
  { key: "modern", label: "Modern", blurb: "Soft rounded cards, sans-serif — a cleaner, newer look." },
  { key: "compact", label: "Compact", blurb: "Dense, smaller type — fits more on one page." },
];

const SAMPLE_SUBJECTS = [
  { name: "Mathematics", score: 85, grade: "A" },
  { name: "English Language", score: 78, grade: "B" },
  { name: "Basic Science", score: 91, grade: "A" },
  { name: "Civic Education", score: 70, grade: "C" },
  { name: "Social Studies", score: 82, grade: "B" },
];

const SAMPLE_BEHAVIOUR_ITEMS = ["Punctuality", "Neatness", "Teamwork"];

/** Looks up the configured grade bands for a sample score, falling back to a
 * simple A/B/C split when the school hasn't set any bands up yet. */
function sampleGrade(score: number, bands: GradeBandDto[]): string {
  if (bands.length) {
    const sorted = [...bands].sort((a, b) => b.minScore - a.minScore);
    const hit = sorted.find((b) => score >= b.minScore);
    if (hit) return hit.grade;
  }
  return score >= 80 ? "A" : score >= 70 ? "B" : score >= 60 ? "C" : "D";
}

/** Illustrative preview only — real cards render from live student/subject data. */
function MiniCardPreview({ templateKey, bw }: { templateKey: string; bw: boolean }) {
  const accent = bw ? "#111827" : "#A33B20";
  const grade = (g: string) => (bw ? "#374151" : g === "A" ? "#1E7D42" : g === "B" ? "#A33B20" : "#B45309");

  if (templateKey === "compact") {
    return (
      <div className="aspect-[3/4] w-full rounded-md border border-gray-200 bg-white p-2 text-[5.5px] leading-tight">
        <div className="flex items-center justify-between rounded-sm px-1 py-1" style={{ backgroundColor: accent }}>
          <span className="font-semibold text-white">Ada Lovelace</span>
          <span className="text-white/80">JSS 2 Gold</span>
        </div>
        <p className="mt-1 text-[5px] text-gray-400">First Term · 2025/2026</p>
        <div className="mt-1 space-y-0.5">
          {SAMPLE_SUBJECTS.map((s) => (
            <div key={s.name} className="flex items-center justify-between py-0.5">
              <span className="truncate text-gray-700">{s.name}</span>
              <span className="flex items-center gap-1">
                <span className="text-gray-500">{s.score}</span>
                <span className="font-semibold" style={{ color: grade(s.grade) }}>{s.grade}</span>
              </span>
            </div>
          ))}
        </div>
        <p className="mt-1 truncate text-[5px] italic text-gray-400">"Excellent performance this term."</p>
      </div>
    );
  }

  if (templateKey === "modern") {
    return (
      <div className="aspect-[3/4] w-full rounded-xl border border-gray-200 bg-white p-2 text-[6px] leading-tight shadow-sm">
        <div className="flex items-center gap-1.5 rounded-lg px-1.5 py-1.5" style={{ backgroundColor: `${accent}1A` }}>
          <div className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-[5px] font-bold text-white" style={{ backgroundColor: accent }}>
            AL
          </div>
          <div>
            <p className="font-semibold text-gray-900">Ada Lovelace</p>
            <p className="text-[5px] text-gray-500">JSS 2 Gold · First Term</p>
          </div>
        </div>
        <div className="mt-1.5 space-y-1">
          {SAMPLE_SUBJECTS.slice(0, 4).map((s) => (
            <div key={s.name} className="flex items-center justify-between rounded-md bg-gray-50 px-1 py-0.5">
              <span className="truncate text-gray-700">{s.name}</span>
              <span
                className="rounded-full px-1 font-semibold text-white"
                style={{ backgroundColor: grade(s.grade) }}
              >
                {s.grade}
              </span>
            </div>
          ))}
        </div>
        <div className="mt-1.5 rounded-lg border border-dashed border-gray-300 px-1 py-1 text-[5px] italic text-gray-500">
          "Excellent performance this term."
        </div>
      </div>
    );
  }

  return (
    <div className="aspect-[3/4] w-full rounded-md border border-gray-300 bg-white p-2 font-serif text-[6px] leading-tight">
      <div className="text-center" style={{ color: accent }}>
        <p className="font-bold">Ada Lovelace</p>
        <p className="text-[5px] text-gray-500">JSS 2 Gold · First Term</p>
      </div>
      <div className="mt-1.5 border-t border-gray-300">
        {SAMPLE_SUBJECTS.slice(0, 4).map((s) => (
          <div key={s.name} className="flex items-center justify-between border-b border-gray-200 py-0.5">
            <span className="truncate text-gray-700">{s.name}</span>
            <span className="flex gap-1">
              <span className="text-gray-500">{s.score}</span>
              <span className="font-bold" style={{ color: grade(s.grade) }}>{s.grade}</span>
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 border border-dashed border-gray-300 px-1 py-1 text-[5px] italic text-gray-500">
        Remark: "Excellent performance this term."
      </div>
    </div>
  );
}

/** Full-size, readable mockup of what a student/parent will see — same sample
 * student, built from the school's actual marks split / rating scale /
 * behaviour items so the admin can judge the real layout, not just a swatch. */
function FullCardPreview({
  templateKey,
  bw,
  caMaxMarks,
  examMaxMarks,
  ratingMax,
  annualSummary,
  gradeBands,
  behaviourItems,
  defaultAdditionalInfo,
  scoresOnly = false,
}: {
  templateKey: string;
  bw: boolean;
  caMaxMarks: number;
  examMaxMarks: number;
  ratingMax: number;
  annualSummary: boolean;
  gradeBands: GradeBandDto[];
  behaviourItems: string[];
  defaultAdditionalInfo: string;
  /** Phase 3 — CA cards show subjects + CA mark only: no exam/total/grade
   * columns, no position/average line, no behaviour or remark sections. */
  scoresOnly?: boolean;
}) {
  const accent = bw ? "#111827" : "#A33B20";
  const grade = (g: string) => (bw ? "#374151" : g === "A" ? "#1E7D42" : g === "B" ? "#A33B20" : g === "C" ? "#B45309" : "#B91C1C");
  const rows = SAMPLE_SUBJECTS.map((s) => {
    const ca = Math.round((s.score * caMaxMarks) / 100);
    const exam = s.score - ca;
    return { ...s, ca, exam, grade: sampleGrade(s.score, gradeBands) };
  });
  const average = Math.round(rows.reduce((sum, r) => sum + r.score, 0) / rows.length);
  const items = behaviourItems.length ? behaviourItems : SAMPLE_BEHAVIOUR_ITEMS;
  const sampleRating = (i: number) => Math.max(1, ratingMax - (i % 2));

  const serif = templateKey === "classic";
  const roundedCards = templateKey === "modern";
  const dense = templateKey === "compact";

  // Real school name/logo/address — so this preview matches what the actual
  // printed card (card-document.tsx) will show, not a made-up school name.
  const school = localData.retrieve("schoolInfo") as SchoolInfo | null;

  return (
    <div className={`w-full rounded-xl border bg-white p-5 text-sm ${serif ? "font-serif border-gray-300" : "border-gray-200"} ${dense ? "text-xs leading-snug" : ""}`}>
      <div className={`flex items-center justify-between gap-3 rounded-lg px-4 py-3 ${roundedCards ? "rounded-xl" : ""}`} style={{ backgroundColor: bw ? "#F3F4F6" : `${accent}14` }}>
        <div className="flex items-center gap-3">
          {school?.logoUrl && <img src={school.logoUrl} alt="" className="size-10 shrink-0 rounded object-contain" />}
          <div>
            <p className="text-[11px] uppercase tracking-wide text-gray-500">{school?.schoolName || "Your school"}</p>
            <h3 className="font-bold" style={{ color: accent }}>{scoresOnly ? "Continuous Assessment Report" : "Term Report Card"}</h3>
            {school?.address && <p className="text-[10px] text-gray-400">{school.address}</p>}
          </div>
        </div>
        <div className="text-right text-[11px] text-gray-500">
          <p>First Term · 2025/2026</p>
          <p>Sample preview</p>
        </div>
      </div>

      <div className={`mt-3 grid grid-cols-2 gap-2 text-xs ${serif && !scoresOnly ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        <div><p className="text-gray-400">Student</p><p className="font-semibold text-gray-900">Ada Lovelace</p></div>
        <div><p className="text-gray-400">Class</p><p className="font-semibold text-gray-900">JSS 2 Gold</p></div>
        {/* Most Nigerian schools have dropped class position from report cards — kept here only
            for the Classic template, for schools that still want it. CA cards never show it —
            there's no class ranking before the exam exists. */}
        {serif && !scoresOnly && <div><p className="text-gray-400">Position</p><p className="font-semibold text-gray-900">3rd of 28</p></div>}
        <div><p className="text-gray-400">Attendance</p><p className="font-semibold text-gray-900">56/60 days</p></div>
      </div>

      <table className="mt-4 w-full border-collapse text-xs">
        <thead>
          <tr className={`text-left text-gray-500 ${serif ? "border-b border-gray-400" : "border-b border-gray-200"}`}>
            <th className="py-1.5 pr-2 font-semibold">Subject</th>
            {scoresOnly ? (
              <th className="py-1.5 text-right font-semibold">CA Score /{caMaxMarks}</th>
            ) : (
              <>
                <th className="py-1.5 pr-2 text-right font-semibold">CA /{caMaxMarks}</th>
                <th className="py-1.5 pr-2 text-right font-semibold">Exam /{examMaxMarks}</th>
                <th className="py-1.5 pr-2 text-right font-semibold">Total</th>
                <th className="py-1.5 text-right font-semibold">Grade</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className={`${roundedCards ? "odd:bg-gray-50" : "border-b border-gray-100"}`}>
              <td className="py-1.5 pr-2 text-gray-800">{r.name}</td>
              {scoresOnly ? (
                <td className="py-1.5 text-right font-semibold text-gray-900">{r.ca}</td>
              ) : (
                <>
                  <td className="py-1.5 pr-2 text-right text-gray-600">{r.ca}</td>
                  <td className="py-1.5 pr-2 text-right text-gray-600">{r.exam}</td>
                  <td className="py-1.5 pr-2 text-right font-semibold text-gray-900">{r.score}</td>
                  <td className="py-1.5 text-right font-bold" style={{ color: grade(r.grade) }}>{r.grade}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {!scoresOnly && (
        <p className="mt-2 text-right text-xs text-gray-500">Average: <span className="font-semibold text-gray-900">{average}%</span></p>
      )}

      {!scoresOnly && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-gray-700">Behaviour & Attitude</p>
          <div className="mt-1.5 space-y-1">
            {items.map((item, i) => (
              <div key={item} className="flex items-center justify-between text-xs">
                <span className="text-gray-600">{item}</span>
                <span className="flex items-center gap-0.5">
                  {Array.from({ length: ratingMax }, (_, star) => (
                    <span key={star} className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: star < sampleRating(i) ? accent : "#E5E7EB" }} />
                  ))}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-4 space-y-2">
        {!scoresOnly && (
          <>
            <div className="rounded-lg border border-dashed border-gray-300 p-2.5 text-xs italic text-gray-600">
              <span className="font-semibold not-italic text-gray-700">Class Teacher's Remark: </span>
              "Ada is attentive and consistently submits work on time. Keep encouraging her with extra reading at home."
            </div>
            <div className="rounded-lg border border-dashed border-gray-300 p-2.5 text-xs italic text-gray-600">
              <span className="font-semibold not-italic text-gray-700">Head Teacher's Remark: </span>
              "A pleasing result. Well done."
            </div>
          </>
        )}
        {defaultAdditionalInfo.trim() ? (
          <div className="rounded-lg border border-dashed border-gray-300 p-2.5 text-xs text-gray-600">
            <span className="font-semibold text-gray-700">Additional Information: </span>
            {defaultAdditionalInfo.trim()}
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-gray-200 p-2.5 text-xs italic text-gray-400">
            Additional Information — nothing set yet. Type something in the "Additional information" card above to see it here.
          </div>
        )}
      </div>

      {annualSummary && !scoresOnly && (
        <div className="mt-3 rounded-lg bg-gray-50 p-2.5 text-xs text-gray-600">
          <span className="font-semibold text-gray-700">Annual Summary: </span>
          Average across all three terms: 83%. Promoted to JSS 3.
        </div>
      )}

      <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-3">
        <p className="text-[10px] text-gray-400">Sample data — for layout preview only.</p>
        <div className="flex items-center gap-1.5 text-gray-400">
          <QrCode className="size-7" strokeWidth={1.25} />
          <span className="text-[10px]">Scan to verify (Phase 2)</span>
        </div>
      </div>
    </div>
  );
}

const ReportCardSettingsPage = () => {
  const { user } = useAuthContext();
  const { loading: featureLoading, enabled: featureEnabled } = useReportCardFeature();

  const isAdmin = user?.roleName === "Administrator" || user?.roleName === "SuperAdministrator";
  const isSuperAdmin = user?.roleName === "SuperAdministrator";

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [forbidden, setForbidden] = useState(false);

  const [caMaxMarks, setCaMaxMarks] = useState(40);
  const [examMaxMarks, setExamMaxMarks] = useState(60);
  const [ratingMax, setRatingMax] = useState(5);
  const [annualSummary, setAnnualSummary] = useState(false);
  const [templateKey, setTemplateKey] = useState("classic");
  const [bw, setBw] = useState(false);
  const [gradeBands, setGradeBands] = useState<GradeBandDto[]>([]);
  const [behaviourItems, setBehaviourItems] = useState<string[]>([]);
  const [newBehaviourItem, setNewBehaviourItem] = useState("");
  const [isCustomised, setIsCustomised] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [defaultAdditionalInfo, setDefaultAdditionalInfo] = useState("");

  // Phase 3 — CA (continuous-assessment) report cards: a second, scores-only
  // card with its own enable switch and its own independent template choice.
  const [caEnabled, setCaEnabled] = useState(false);
  const [caTemplateKey, setCaTemplateKey] = useState("classic");
  const [caBw, setCaBw] = useState(false);
  const [previewCardType, setPreviewCardType] = useState<"Term" | "CA">("Term");

  useEffect(() => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    reportCardService
      .getSettings()
      .then((res) => {
        const s = res.data.data;
        setIsCustomised(s.isCustomised);
        setCaMaxMarks(s.caMaxMarks);
        setExamMaxMarks(s.examMaxMarks);
        setRatingMax(s.ratingMax);
        setAnnualSummary(s.annualSummary);
        setTemplateKey(s.templateKey ?? "classic");
        setBw(!!parseTemplateOptions(s.templateOptions).bw);
        setDefaultAdditionalInfo(s.defaultAdditionalInfo ?? "");
        setGradeBands(s.gradeBands);
        setBehaviourItems(s.behaviourItems);
        setCaEnabled(s.caEnabled);
        setCaTemplateKey(s.caTemplateKey ?? "classic");
        setCaBw(!!parseTemplateOptions(s.caTemplateOptions).bw);
      })
      .catch((err) => {
        if (err?.response?.status === 403) setForbidden(true);
        else toast.error(getErrorMessage(err, "Failed to load report card settings."));
      })
      .finally(() => setLoading(false));
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <AccessDeniedCard
        title="Only admins can manage report card settings"
        line="Ask a school admin if you need access to this page."
        backTo="/admin"
      />
    );
  }

  if (featureLoading || loading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <Loader2 className="mb-3 size-8 animate-spin text-chestnut" />
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (featureEnabled === false) return <FeatureOffCard />;

  if (forbidden) {
    return (
      <AccessDeniedCard
        title="You don't have the Manage Report Cards permission"
        line="Ask a Super Administrator to give you the Manage Report Cards permission."
        backTo="/admin"
      />
    );
  }

  const marksTotal = caMaxMarks + examMaxMarks;
  const marksValid = marksTotal === 100;
  const ratingValid = ratingMax >= 3 && ratingMax <= 10;
  const zeroband = gradeBands.some((b) => b.minScore === 0);
  const bandsValid = gradeBands.length === 0 || zeroband;
  const formValid = marksValid && ratingValid && bandsValid;

  const setCa = (v: number) => {
    setCaMaxMarks(v);
    setExamMaxMarks(100 - v);
  };
  const setExam = (v: number) => {
    setExamMaxMarks(v);
    setCaMaxMarks(100 - v);
  };

  const updateBand = (idx: number, patch: Partial<GradeBandInput>) => {
    setGradeBands((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };
  const addBand = () => {
    setGradeBands((prev) => [...prev, { grade: "", minScore: 0, maxScore: 0, meaning: "" }]);
  };
  const removeBand = (idx: number) => setGradeBands((prev) => prev.filter((_, i) => i !== idx));

  const addBehaviourItem = () => {
    const v = newBehaviourItem.trim();
    if (!v || behaviourItems.length >= 30 || behaviourItems.includes(v)) return;
    setBehaviourItems((prev) => [...prev, v]);
    setNewBehaviourItem("");
  };
  const removeBehaviourItem = (item: string) => setBehaviourItems((prev) => prev.filter((i) => i !== item));

  const handleSave = async () => {
    if (!formValid) {
      toast.error("CA + Exam must total 100, rating max must be 3-10, and one grade band must start at 0.");
      return;
    }
    setSaving(true);
    try {
      const res = await reportCardService.updateSettings({
        caMaxMarks,
        examMaxMarks,
        ratingMax,
        annualSummary,
        templateKey,
        templateOptions: JSON.stringify({ bw }),
        defaultAdditionalInfo: defaultAdditionalInfo.trim() || null,
        gradeBands: gradeBands.map((b) => ({ grade: b.grade, minScore: b.minScore, meaning: b.meaning })),
        behaviourItems,
        caEnabled,
        caTemplateKey,
        caTemplateOptions: JSON.stringify({ bw: caBw }),
      });
      const s = res.data.data;
      setIsCustomised(s.isCustomised);
      setGradeBands(s.gradeBands);
      toast.success("Settings saved.");
    } catch (err) {
      if ((err as any)?.response?.status === 403) {
        setForbidden(true);
      } else {
        toast.error(getErrorMessage(err, "Failed to save settings."));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="font-poppins w-full space-y-4 p-3 md:p-4">
      <div className="flex items-center gap-2">
        <SettingsIcon className="size-5 text-chestnut" />
        <h1 className="text-lg font-bold text-gray-900">Report Card Settings</h1>
      </div>
      {!isCustomised && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
          Using default settings — nothing has been saved yet.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Marks &amp; ratings</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>CA max marks</Label>
            <Input
              type="number"
              min={0}
              max={100}
              value={caMaxMarks}
              onChange={(e) => setCa(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Exam max marks</Label>
            <Input
              type="number"
              min={0}
              max={100}
              value={examMaxMarks}
              onChange={(e) => setExam(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Rating max (stars)</Label>
            <Input
              type="number"
              min={3}
              max={10}
              value={ratingMax}
              onChange={(e) => setRatingMax(Math.max(3, Math.min(10, Number(e.target.value) || 3)))}
            />
          </div>
          {!marksValid && <p className="sm:col-span-3 text-xs text-rose-600">CA + Exam must total 100 (currently {marksTotal}).</p>}
          <div className="sm:col-span-3 flex items-center justify-between rounded-lg border border-border px-3 py-2">
            <div>
              <p className="text-sm font-medium text-foreground">Annual summary</p>
              <p className="text-xs text-muted-foreground">Show a combined yearly summary on third-term cards.</p>
            </div>
            <Switch checked={annualSummary} onCheckedChange={setAnnualSummary} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Additional information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-xs text-muted-foreground">
            Shown on every student's card for the current settings (e.g. resumption date, a fees reminder). Leave blank to show nothing.
            Cards already approved or published keep whatever was here when they were approved — editing this won't change them.
          </p>
          <Textarea
            value={defaultAdditionalInfo}
            onChange={(e) => setDefaultAdditionalInfo(e.target.value.slice(0, 1000))}
            placeholder="e.g. School resumes Monday, 12th January 2026."
            rows={3}
          />
          <p className="text-right text-[11px] text-muted-foreground">{defaultAdditionalInfo.length}/1000</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Palette className="size-4" /> Template
          </CardTitle>
          <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => { setPreviewCardType("Term"); setPreviewOpen(true); }}>
            <Eye className="size-3.5" /> Preview with sample data
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {TEMPLATES.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTemplateKey(t.key)}
                className={`rounded-xl border-2 p-3 text-left transition-colors ${
                  templateKey === t.key ? "border-chestnut bg-chestnut/5" : "border-gray-200 hover:border-gray-300"
                }`}
              >
                <MiniCardPreview templateKey={t.key} bw={bw} />
                <p className="mt-2 text-sm font-semibold text-gray-900">{t.label}</p>
                <p className="text-xs text-muted-foreground">{t.blurb}</p>
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
            <div>
              <p className="text-sm font-medium text-foreground">Black and white</p>
              <p className="text-xs text-muted-foreground">Every template must stay readable on a mono printer.</p>
            </div>
            <Switch checked={bw} onCheckedChange={setBw} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Palette className="size-4" /> CA Report Card
          </CardTitle>
          {caEnabled && (
            <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => { setPreviewCardType("CA"); setPreviewOpen(true); }}>
              <Eye className="size-3.5" /> Preview with sample data
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
            <div>
              <p className="text-sm font-medium text-foreground">Issue CA report cards</p>
              <p className="text-xs text-muted-foreground">
                A lighter, scores-only interim card (CA marks only — no exam, total, grade, behaviour or remarks) a class
                teacher can build and publish mid-term, before the exam happens.
              </p>
            </div>
            <Switch checked={caEnabled} onCheckedChange={setCaEnabled} />
          </div>

          {caEnabled && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setCaTemplateKey(t.key)}
                    className={`rounded-xl border-2 p-3 text-left transition-colors ${
                      caTemplateKey === t.key ? "border-chestnut bg-chestnut/5" : "border-gray-200 hover:border-gray-300"
                    }`}
                  >
                    <MiniCardPreview templateKey={t.key} bw={caBw} />
                    <p className="mt-2 text-sm font-semibold text-gray-900">{t.label}</p>
                    <p className="text-xs text-muted-foreground">{t.blurb}</p>
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                <div>
                  <p className="text-sm font-medium text-foreground">Black and white</p>
                  <p className="text-xs text-muted-foreground">Every template must stay readable on a mono printer.</p>
                </div>
                <Switch checked={caBw} onCheckedChange={setCaBw} />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <AlertDialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {TEMPLATES.find((t) => t.key === (previewCardType === "CA" ? caTemplateKey : templateKey))?.label} template — sample {previewCardType === "CA" ? "CA " : ""}card
            </AlertDialogTitle>
            <AlertDialogDescription>
              This is a made-up student used only to show how {previewCardType === "CA" ? "CA scores" : "scores, grades, behaviour ratings and remarks"} will lay out — not a real report card.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FullCardPreview
            templateKey={previewCardType === "CA" ? caTemplateKey : templateKey}
            bw={previewCardType === "CA" ? caBw : bw}
            caMaxMarks={caMaxMarks}
            examMaxMarks={examMaxMarks}
            ratingMax={ratingMax}
            annualSummary={annualSummary}
            gradeBands={gradeBands}
            behaviourItems={behaviourItems}
            defaultAdditionalInfo={defaultAdditionalInfo}
            scoresOnly={previewCardType === "CA"}
          />
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Card>
        <CardHeader>
          <CardTitle>Grade bands</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {!bandsValid && <p className="text-xs text-rose-600">One grade band must start at 0 (the lowest grade).</p>}
          {gradeBands.map((band, idx) => (
            <div key={idx} className="grid grid-cols-[1fr_1fr_2fr_auto] items-end gap-2 rounded-xl border border-border p-3">
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Grade</Label>
                <Input value={band.grade} onChange={(e) => updateBand(idx, { grade: e.target.value })} placeholder="A" />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Lowest score</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={band.minScore}
                  onChange={(e) => updateBand(idx, { minScore: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Meaning</Label>
                <Input value={band.meaning} onChange={(e) => updateBand(idx, { meaning: e.target.value })} placeholder="Excellent" />
              </div>
              <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-rose-600" onClick={() => removeBand(idx)}>
                <Trash2 className="size-4" />
              </Button>
              {band.maxScore != null && (
                <p className="col-span-4 -mt-1 text-[11px] text-muted-foreground">Range: {band.minScore}–{band.maxScore}</p>
              )}
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={addBand} className="gap-1.5">
            <Plus className="size-3.5" /> Add grade band
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Behaviour items</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {behaviourItems.map((item) => (
              <span key={item} className="inline-flex items-center gap-1.5 rounded-full bg-chestnut/10 px-3 py-1 text-xs font-medium text-chestnut">
                {item}
                <button type="button" onClick={() => removeBehaviourItem(item)} className="text-chestnut/60 hover:text-chestnut">
                  <Trash2 className="size-3" />
                </button>
              </span>
            ))}
            {behaviourItems.length === 0 && <p className="text-xs text-muted-foreground">No behaviour items yet.</p>}
          </div>
          <div className="flex gap-2">
            <Input
              value={newBehaviourItem}
              onChange={(e) => setNewBehaviourItem(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addBehaviourItem())}
              placeholder="e.g. Punctuality"
              disabled={behaviourItems.length >= 30}
            />
            <Button type="button" variant="outline" onClick={addBehaviourItem} disabled={behaviourItems.length >= 30}>
              Add
            </Button>
          </div>
          <p className="text-[11px] text-muted-foreground">{behaviourItems.length}/30</p>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving || !formValid} className="gap-2 bg-chestnut text-white hover:bg-chestnut/90">
          {saving && <Loader2 className="size-3.5 animate-spin" />}
          Save settings
        </Button>
      </div>
      {!isSuperAdmin && <p className="text-right text-[11px] text-muted-foreground">Saving requires the Manage Report Cards permission.</p>}
    </div>
  );
};

export default ReportCardSettingsPage;
