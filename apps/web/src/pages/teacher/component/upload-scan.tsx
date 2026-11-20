import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { ArrowRight, CheckCircle2, FileText, ImagePlus, Loader2, ScanText, Upload, X } from "lucide-react";
import {
  Button,
  Card,
  Checkbox,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@bluethub/ui-kit";
import { schoolService } from "@/services/school";
import { questionJobService, type JobQuestionType } from "@/services/question-job";
import { isTeacherRoleData, useAuthContext } from "@/contexts/auth-context";
import PageHeader from "@/component/page-header";

// ── Types ──────────────────────────────────────────────────────────────────
interface Option { id: string; name: string; }

const ADMIN_ROLES = ["SuperAdministrator", "Administrator"];
const MAX_BYTES = 20 * 1024 * 1024;
const ACCEPT =
  "image/jpeg,image/jpg,image/png,image/webp,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pdf,.doc,.docx";

const QUESTION_TYPES: { value: JobQuestionType; label: string; hint: string }[] = [
  { value: "Objective", label: "Objective", hint: "Multiple choice" },
  { value: "Theory", label: "Theory", hint: "Written answers" },
  { value: "TrueFalse", label: "True / False", hint: "Two options" },
];

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

/** Image, PDF, DOC or DOCX by MIME type or extension (some browsers report docs as octet-stream). */
function isAllowedFile(file: File): boolean {
  const name = file.name.toLowerCase();
  const type = (file.type || "").toLowerCase();
  return (
    /^image\/(jpeg|jpg|png|webp)$/.test(type) ||
    type.includes("pdf") ||
    type.includes("word") ||
    type.includes("officedocument") ||
    type === "application/octet-stream" ||
    /\.(jpe?g|png|webp|pdf|docx?)$/.test(name)
  );
}

// ── Small helpers ──────────────────────────────────────────────────────────
const Field = ({ label, children, required }: { label: string; children: React.ReactNode; required?: boolean }) => (
  <div className="space-y-1.5">
    <Label className="text-[11px] font-semibold text-muted-foreground">
      {label} {required && <span className="text-destructive">*</span>}
    </Label>
    {children}
  </div>
);

const Pick = ({
  value, options, placeholder, onSelect, loading, disabled,
}: {
  value: string; options: Option[]; placeholder: string; onSelect: (id: string) => void; loading?: boolean; disabled?: boolean;
}) => (
  <Select value={value} onValueChange={onSelect} disabled={disabled || loading}>
    <SelectTrigger className="w-full">
      <SelectValue placeholder={loading ? "Loading…" : options.length === 0 && !disabled ? "Nothing to choose yet" : placeholder} />
    </SelectTrigger>
    <SelectContent>
      {options.map((o) => (
        <SelectItem key={o.id} value={o.id}>
          {o.name}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

// ── Main component ─────────────────────────────────────────────────────────
const UploadScan = () => {
  const navigate = useNavigate();
  const outlet = useOutletContext<{ openMobileNav?: () => void } | undefined>();
  const fileRef = useRef<HTMLInputElement>(null);
  const { user, isLoading: authLoading, refreshUser } = useAuthContext();
  const isAdmin = ADMIN_ROLES.includes(user?.roleName ?? "");

  // Cascade state
  const [classroomId, setClassroomId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [topics, setTopics] = useState<Option[]>([]);
  const [topicsLoading, setTopicsLoading] = useState(false);
  const [topicId, setTopicId] = useState("");
  const [subtopics, setSubtopics] = useState<Option[]>([]);
  const [subtopicId, setSubtopicId] = useState("");
  const [topicsData, setTopicsData] = useState<any[]>([]);

  // Admins aren't assigned to classes, so they choose from every class and its subjects.
  const [adminClassrooms, setAdminClassrooms] = useState<Option[]>([]);
  const [adminSubjects, setAdminSubjects] = useState<Option[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);

  // Form fields
  const [questionType, setQuestionType] = useState<JobQuestionType>("Objective");
  const [hasImages, setHasImages] = useState(false);
  const [marksAllocation, setMarksAllocation] = useState(1);
  const [isAdminOnly, setIsAdminOnly] = useState(false);

  // File
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  // Submission
  const [submitting, setSubmitting] = useState(false);
  const [submittedJobId, setSubmittedJobId] = useState<string | null>(null);

  const teacherClassrooms = useMemo<Option[]>(() => {
    const roleData = user?.roleData;
    if (!roleData || !isTeacherRoleData(roleData)) return [];
    return roleData.classrooms.map((item) => ({ id: String(item.classroomId), name: String(item.className) }));
  }, [user?.roleData]);

  const teacherSubjects = useMemo<Option[]>(() => {
    const roleData = user?.roleData;
    if (!roleData || !isTeacherRoleData(roleData)) return [];
    const selected = roleData.classrooms.find((item) => String(item.classroomId) === classroomId);
    return (selected?.subjects ?? []).map((item) => ({ id: String(item.subjectId), name: String(item.subjectName) }));
  }, [user?.roleData, classroomId]);

  const classrooms = isAdmin ? adminClassrooms : teacherClassrooms;
  const subjects = isAdmin ? adminSubjects : teacherSubjects;

  useEffect(() => {
    if (!authLoading) void refreshUser();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading]);

  // Admin: every class.
  useEffect(() => {
    if (!isAdmin) return;
    setAdminLoading(true);
    schoolService
      .getAllClassRooms({ pageNumber: 1, pageSize: 200 })
      .then((res) => {
        const payload = (res.data as any)?.data;
        const raw: any[] = Array.isArray(payload) ? payload : (payload?.classrooms ?? payload?.Classrooms ?? []);
        setAdminClassrooms(raw.map((c) => ({ id: String(c.id ?? c.Id), name: String(c.name ?? c.Name ?? c.className ?? "") })).filter((c) => c.id));
      })
      .catch(() => toast.error("Classes couldn't be loaded"))
      .finally(() => setAdminLoading(false));
  }, [isAdmin]);

  // Admin: the chosen class's subjects.
  useEffect(() => {
    if (!isAdmin || !classroomId) {
      setAdminSubjects([]);
      return;
    }
    setAdminLoading(true);
    schoolService
      .getSubjectsByClassroomId(classroomId)
      .then((res) => {
        const data = (res.data as any)?.data;
        const flat = [...(data?.majorSubjects ?? []), ...(data?.minorSubjects ?? [])];
        setAdminSubjects(flat.map((s: any) => ({ id: String(s.subjectId ?? s.id), name: String(s.subjectName ?? s.subject ?? s.name) })));
      })
      .catch(() => toast.error("Subjects couldn't be loaded"))
      .finally(() => setAdminLoading(false));
  }, [isAdmin, classroomId]);

  // Teacher: drop a selection that's no longer in their assignments.
  useEffect(() => {
    if (isAdmin) return;
    if (classroomId && !teacherClassrooms.some((item) => item.id === classroomId)) {
      setClassroomId("");
      setSubjectId("");
    }
  }, [isAdmin, classroomId, teacherClassrooms]);

  useEffect(() => {
    if (isAdmin) return;
    if (subjectId && !teacherSubjects.some((item) => item.id === subjectId)) setSubjectId("");
  }, [isAdmin, subjectId, teacherSubjects]);

  // Topics for the subject.
  useEffect(() => {
    setTopicId("");
    setSubtopicId("");
    setTopics([]);
    setSubtopics([]);
    setTopicsData([]);
    if (!subjectId) return;
    setTopicsLoading(true);
    schoolService
      .getSubjectCurriculum(subjectId, classroomId)
      .then((res) => {
        const raw = (res.data as any)?.data ?? (res.data as any)?.Data ?? {};
        const nextTopics: any[] = raw.Topics ?? raw.topics ?? [];
        setTopicsData(nextTopics);
        setTopics(nextTopics.map((t: any) => ({ id: String(t.Id ?? t.id ?? t.topicId ?? ""), name: String(t.Name ?? t.name ?? t.topicName ?? "") })));
      })
      .catch(() => toast.error("Topics couldn't be loaded"))
      .finally(() => setTopicsLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId]);

  // Sub-topics come with the topic.
  useEffect(() => {
    setSubtopicId("");
    if (!topicId) {
      setSubtopics([]);
      return;
    }
    const matched = topicsData.find((t: any) => String(t.Id ?? t.id ?? t.topicId) === topicId);
    setSubtopics(
      (matched?.SubTopics ?? matched?.subTopics ?? []).map((s: any) => ({
        id: String(s.Id ?? s.id ?? s.subTopicId ?? ""),
        name: String(s.Name ?? s.name ?? s.subTopicName ?? ""),
      }))
    );
  }, [topicId, topicsData]);

  const handleClassroomChange = (id: string) => {
    setClassroomId(id);
    setSubjectId("");
  };

  const missingFields = useMemo(() => {
    const missing: string[] = [];
    if (!imageFile) missing.push("a file");
    if (!classroomId) missing.push("class");
    if (!subjectId) missing.push("subject");
    if (!topicId) missing.push("topic");
    if (!subtopicId) missing.push("sub-topic");
    if (!(marksAllocation >= 1)) missing.push("marks of 1 or more");
    return missing;
  }, [imageFile, classroomId, subjectId, topicId, subtopicId, marksAllocation]);

  // ── File pick ────────────────────────────────────────────────────────────
  const takeFile = (file: File) => {
    if (!isAllowedFile(file)) {
      toast.error("Use an image (JPG, PNG, WebP), PDF, DOC or DOCX file.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error(`That file is ${formatSize(file.size)}. The limit is 20 MB.`);
      return;
    }
    setImageFile(file);
    const isImage = file.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(file.name);
    if (isImage) {
      const reader = new FileReader();
      reader.onload = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
    } else {
      setImagePreview(null);
    }
  };

  const clearFile = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  // ── Submit ───────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!imageFile || missingFields.length > 0) return;

    const form = new FormData();
    // Send both keys for backward compatibility with existing backend binders.
    form.append("image", imageFile);
    form.append("file", imageFile);
    form.append("ClassroomId", classroomId);
    form.append("SubjectId", subjectId);
    form.append("TopicId", topicId);
    form.append("SubTopicId", subtopicId);
    form.append("QuestionType", questionType);
    form.append("HasImages", String(hasImages));
    form.append("MarksAllocation", String(marksAllocation));
    // Server forces this back to false for any non-admin caller regardless
    // of what's sent, so it's safe to only ever send it when isAdmin is true.
    if (isAdmin && isAdminOnly) form.append("IsAdminOnly", "true");

    setSubmitting(true);
    try {
      const { data } = await questionJobService.submitJob(form);
      const jobId = data.data?.jobId ?? (data as any).jobId;
      setSubmittedJobId(jobId);
      toast.success("File sent for extraction");
    } catch (err) {
      const e = err as AxiosError<{ responseMessage?: string }>;
      toast.error(e.response?.data?.responseMessage ?? e.message ?? "The file couldn't be sent. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const uploadsPath = isAdmin ? "/admin/assessment/my-uploads" : "/teacher/assessments/My-Uploads";
  const header = (
    <PageHeader
      title="Extract questions"
      description="Upload a past paper or worksheet and its questions are extracted for you to review."
      icon={ScanText}
      onMenu={outlet?.openMobileNav}
      onBack={() => navigate(-1)}
    />
  );

  // ── Success state ────────────────────────────────────────────────────────
  if (submittedJobId) {
    return (
      <div className="font-poppins">
        <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
          {header}
          <div className="mx-auto max-w-xl p-4 sm:p-6">
            <Card className="items-center gap-4 px-6 py-10 text-center">
              <CheckCircle2 className="h-14 w-14 text-emerald-500" />
              <div>
                <h2 className="text-lg font-semibold text-foreground">File sent for extraction</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Questions are being pulled out of your file now. This can take a few minutes. When it’s done, review and
                  confirm them in My uploads before they join the question bank.
                </p>
                <p className="mt-3 font-mono text-[11px] text-muted-foreground">Job ID: {submittedJobId}</p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setSubmittedJobId(null);
                    clearFile();
                  }}
                >
                  Upload another
                </Button>
                <Button onClick={() => navigate(uploadsPath)}>
                  Go to My uploads <ArrowRight />
                </Button>
              </div>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="font-poppins">
      <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
        {header}

        <div className="mx-auto max-w-6xl p-4 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row">
            {/* ── Left: the file ── */}
            <div className="min-w-0 flex-1 space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept={ACCEPT}
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) takeFile(f);
                  e.target.value = "";
                }}
              />

              {imageFile ? (
                <Card className="gap-0 overflow-hidden py-0">
                  {imagePreview ? (
                    <div className="flex min-h-72 items-center justify-center bg-muted/40 p-3">
                      <img src={imagePreview} alt="Uploaded question page" className="max-h-[28rem] w-auto rounded-md object-contain" />
                    </div>
                  ) : (
                    <div className="flex min-h-72 flex-col items-center justify-center gap-3 bg-muted/40 p-6 text-center">
                      <FileText className="h-12 w-12 text-chestnut/50" />
                      <p className="text-xs text-muted-foreground">Preview isn’t available for documents. The whole file will be read.</p>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{imageFile.name}</p>
                      <p className="text-[11px] text-muted-foreground">{formatSize(imageFile.size)}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                        Change file
                      </Button>
                      <Button variant="ghost" size="icon-sm" onClick={clearFile} aria-label="Remove file">
                        <X />
                      </Button>
                    </div>
                  </div>
                </Card>
              ) : (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    const f = e.dataTransfer.files[0];
                    if (f) takeFile(f);
                  }}
                  className={`flex min-h-72 w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 text-center transition-colors ${
                    dragging ? "border-chestnut bg-chestnut/5" : "border-chestnut/25 bg-card hover:border-chestnut/50 hover:bg-chestnut/[0.02]"
                  }`}
                >
                  <span className={`flex h-14 w-14 items-center justify-center rounded-full ${dragging ? "bg-chestnut/10 text-chestnut" : "bg-muted text-muted-foreground"}`}>
                    <ImagePlus className="h-6 w-6" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-foreground">
                      Drag and drop a question file, or <span className="text-chestnut">browse</span>
                    </span>
                    <span className="mt-1 block text-xs text-muted-foreground">JPG, PNG, WebP, PDF, DOC or DOCX · up to 20 MB</span>
                  </span>
                </button>
              )}

              <ol className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
                {["Upload a clear photo or document", "Questions are extracted automatically", "Review and confirm them in My uploads"].map((s, i) => (
                  <li key={s} className="flex items-start gap-2 rounded-lg border border-border bg-card px-3 py-2">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-chestnut/10 text-[10px] font-semibold text-chestnut">
                      {i + 1}
                    </span>
                    {s}
                  </li>
                ))}
              </ol>
            </div>

            {/* ── Right: where the questions go ── */}
            <Card className="h-fit gap-4 p-4 sm:p-5 lg:w-80 lg:shrink-0">
              <h2 className="text-sm font-semibold text-foreground">Where these questions belong</h2>
              <Field label="Class" required>
                <Pick
                  value={classroomId}
                  options={classrooms}
                  placeholder="Choose a class"
                  onSelect={handleClassroomChange}
                  loading={authLoading || (isAdmin && adminLoading && classrooms.length === 0)}
                />
              </Field>
              <Field label="Subject" required>
                <Pick
                  value={subjectId}
                  options={subjects}
                  placeholder={classroomId ? "Choose a subject" : "Choose a class first"}
                  onSelect={setSubjectId}
                  loading={isAdmin && adminLoading && !!classroomId && subjects.length === 0}
                  disabled={!classroomId}
                />
              </Field>
              <Field label="Topic" required>
                <Pick
                  value={topicId}
                  options={topics}
                  placeholder={subjectId ? "Choose a topic" : "Choose a subject first"}
                  onSelect={setTopicId}
                  loading={topicsLoading}
                  disabled={!subjectId}
                />
              </Field>
              <Field label="Sub-topic" required>
                <Pick
                  value={subtopicId}
                  options={subtopics}
                  placeholder={topicId ? "Choose a sub-topic" : "Choose a topic first"}
                  onSelect={setSubtopicId}
                  disabled={!topicId}
                />
              </Field>

              <Field label="Question type" required>
                <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Question type">
                  {QUESTION_TYPES.map((t) => {
                    const active = questionType === t.value;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setQuestionType(t.value)}
                        title={t.hint}
                        className={`rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                          active ? "border-chestnut bg-chestnut/5 text-chestnut" : "border-border text-muted-foreground hover:border-chestnut/30"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </Field>

              <Field label="Marks per question" required>
                <Input
                  type="number"
                  min={1}
                  max={100}
                  value={marksAllocation}
                  onChange={(e) => setMarksAllocation(Number(e.target.value))}
                  aria-invalid={!(marksAllocation >= 1)}
                />
              </Field>

              <label className="flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
                <Checkbox checked={hasImages} onCheckedChange={(v) => setHasImages(v === true)} className="mt-0.5" />
                <span>
                  Questions include images or diagrams
                  <span className="block text-[11px] text-muted-foreground">Helps the extractor keep them with their questions.</span>
                </span>
              </label>

              {/* Admin-only tier — visible only to Administrator/SuperAdministrator */}
              {isAdmin && (
                <label className="flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
                  <Checkbox checked={isAdminOnly} onCheckedChange={(v) => setIsAdminOnly(v === true)} className="mt-0.5" />
                  <span>
                    Admin-only questions
                    <span className="block text-[11px] text-muted-foreground">Hidden from teachers in the question bank.</span>
                  </span>
                </label>
              )}

              <Button onClick={handleSubmit} disabled={submitting || missingFields.length > 0} className="w-full">
                {submitting ? <Loader2 className="animate-spin" /> : <Upload />}
                {submitting ? "Sending…" : "Extract questions"}
              </Button>
              <p className="text-[11px] text-muted-foreground" aria-live="polite">
                {missingFields.length > 0 ? `Still needed: ${missingFields.join(", ")}.` : "Ready to extract."}
              </p>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

export default UploadScan;
