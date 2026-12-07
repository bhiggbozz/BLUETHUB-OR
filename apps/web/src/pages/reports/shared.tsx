import { useEffect, useState } from "react";
import { ShieldAlert, Users } from "lucide-react";
import { Button, Card, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluethub/ui-kit";
import { useNavigate } from "react-router-dom";
import { schoolService } from "@/services/school";
import { calendarService, type CalendarTermDto } from "@/services/calendar";
import { isTeacherRoleData } from "@/contexts/auth-context";
import type { ReportCardStatus, ReportCardType } from "@/services/report-card";

/** Administrator/SuperAdministrator see every classroom in the school;
 * every other staff role (SubjectTeacher/ClassTeacher/HeadTeacher) is scoped
 * to their own assigned classrooms. Same split already used for the
 * classroom-list fetch in create-syllabus.tsx. */
export const isSchoolWideAdmin = (roleName?: string) => roleName === "Administrator" || roleName === "SuperAdministrator";

/** Only these roles may author report cards (build subject scores, generate
 * class cards). SubjectTeacher is deliberately excluded. Approving/publishing
 * is a separate, narrower set (see APPROVER_ROLES in approvals.tsx/card-editor.tsx). */
export const GENERATOR_ROLES = ["Administrator", "SuperAdministrator", "HeadTeacher", "ClassTeacher"];

export interface TemplateOptions {
  bw?: boolean;
}

/** `templateOptions` is opaque JSON on the backend — parse defensively. */
export function parseTemplateOptions(raw: string | null): TemplateOptions {
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export interface ClassroomOption {
  classroomId: string;
  className: string;
}

export function useClassroomOptions(user: { id?: string; roleName?: string; roleData?: unknown } | null | undefined) {
  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    if (isSchoolWideAdmin(user.roleName)) {
      schoolService
        .getAllClassRooms({ pageNumber: 1, pageSize: 200 })
        .then((res) => {
          const payload = (res.data as any)?.data;
          const rows: any[] = Array.isArray(payload) ? payload : (payload?.classrooms ?? payload?.Classrooms ?? []);
          setClassrooms(
            rows
              .map((c) => ({ classroomId: String(c.id ?? c.Id ?? c.classroomId ?? ""), className: String(c.name ?? c.Name ?? c.className ?? "") }))
              .filter((c) => c.classroomId)
          );
        })
        .catch(() => setClassrooms([]))
        .finally(() => setLoading(false));
    } else {
      const roleData = user.roleData as any;
      if (roleData && isTeacherRoleData(roleData)) {
        setClassrooms(roleData.classrooms.map((c: any) => ({ classroomId: c.classroomId, className: c.className })));
      } else {
        setClassrooms([]);
      }
      setLoading(false);
    }
  }, [user?.id, user?.roleName, user?.roleData]);

  return { classrooms, loading };
}

export interface SubjectOption {
  subjectId: string;
  subjectName: string;
}

export function useClassroomSubjects(classroomId: string | null) {
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!classroomId) {
      setSubjects([]);
      return;
    }
    setLoading(true);
    schoolService
      .getSubjectsByClassroomId(classroomId)
      .then((res) => {
        const data = (res.data as any)?.data;
        const major: any[] = data?.majorSubjects ?? [];
        const minor: any[] = data?.minorSubjects ?? [];
        setSubjects(
          [...major, ...minor].map((s) => ({
            subjectId: String(s.id ?? s.subjectId ?? ""),
            subjectName: String(s.subject ?? s.subjectName ?? s.name ?? ""),
          }))
        );
      })
      .catch(() => setSubjects([]))
      .finally(() => setLoading(false));
  }, [classroomId]);

  return { subjects, loading };
}

/** The current academic session's terms — every subject-scores/class-cards
 * screen needs a term picker scoped to "right now". `data` is null when the
 * school hasn't set up a calendar yet (not an error). */
export function useCurrentTerms() {
  const [terms, setTerms] = useState<CalendarTermDto[]>([]);
  const [sessionName, setSessionName] = useState("");
  const [loading, setLoading] = useState(true);
  const [hasCalendar, setHasCalendar] = useState(true);

  useEffect(() => {
    calendarService
      .getCurrentSession()
      .then((res) => {
        const session = res.data.data;
        if (!session) {
          setHasCalendar(false);
          setTerms([]);
          return;
        }
        setSessionName(session.name);
        setTerms(session.terms);
      })
      .catch(() => setHasCalendar(false))
      .finally(() => setLoading(false));
  }, []);

  const currentTermId = terms.find((t) => t.status === "Current")?.id ?? null;

  return { terms, sessionName, loading, hasCalendar, currentTermId };
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { id: string; name: string }[];
  placeholder: string;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] font-semibold text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Two-way segmented control for Term vs CA report cards — a type isn't a
 * long list, so this is a toggle rather than a FilterSelect dropdown. */
export function CardTypeToggle({ value, onChange }: { value: ReportCardType; onChange: (v: ReportCardType) => void }) {
  const options: { value: ReportCardType; label: string }[] = [
    { value: "Term", label: "Term" },
    { value: "CA", label: "CA" },
  ];
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] font-semibold text-muted-foreground">Card type</Label>
      <div className="inline-flex rounded-lg border border-border p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              value === o.value ? "bg-chestnut text-white" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Small pill shown next to a listed card so Term vs CA cards are visually
 * distinct wherever both can appear in the same list (student/parent views). */
export function CardTypeBadge({ cardType }: { cardType: ReportCardType }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
        cardType === "CA" ? "bg-sky-50 text-sky-700" : "bg-gray-100 text-gray-600"
      }`}
    >
      {cardType === "CA" ? "CA" : "Term"}
    </span>
  );
}

export function EmptyCard({ icon: Icon = Users, title, line }: { icon?: typeof Users; title: string; line: string }) {
  return (
    <Card className="items-center gap-2 px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-chestnut/10 text-chestnut">
        <Icon className="h-6 w-6" />
      </span>
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <p className="max-w-sm text-sm text-muted-foreground">{line}</p>
    </Card>
  );
}

/** Same shape as the SuperAdmin-only gate in admin-permissions/index.tsx —
 * copy this for any in-page permission/role gate in this feature. */
export function AccessDeniedCard({ title, line, backTo }: { title: string; line: string; backTo: string }) {
  const navigate = useNavigate();
  return (
    <div className="font-poppins p-5 sm:p-7">
      <Card className="mx-auto max-w-lg items-center gap-3 px-6 py-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <ShieldAlert className="h-6 w-6" />
        </span>
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <p className="text-sm text-muted-foreground">{line}</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => navigate(backTo)}>
          Go back
        </Button>
      </Card>
    </div>
  );
}

/** Shown wherever a term picker exists and `useCurrentTerms().hasCalendar` is
 * false — there is no running academic session to default to or build against. */
export function NoCalendarBanner() {
  return (
    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
      No academic session is set up yet — ask an admin to set up the academic calendar before preparing report cards.
    </p>
  );
}

/** Feature-flag gate shared by every report-card screen. */
export function FeatureOffCard() {
  return (
    <EmptyCard
      title="Report cards aren't switched on yet"
      line="Ask your school admin to turn on Report Cards in school settings."
    />
  );
}

export const REPORT_CARD_STATUS_LABEL: Record<ReportCardStatus, string> = {
  NotBuilt: "Not built",
  Draft: "Draft",
  PendingApproval: "Pending approval",
  Approved: "Approved",
  Published: "Published",
};

export const REPORT_CARD_STATUS_CLASS: Record<ReportCardStatus, string> = {
  NotBuilt: "bg-gray-100 text-gray-600",
  Draft: "bg-amber-50 text-amber-700",
  PendingApproval: "bg-blue-50 text-blue-700",
  Approved: "bg-emerald-50 text-emerald-700",
  Published: "bg-chestnut/10 text-chestnut",
};

export function StatusBadge({ status }: { status: ReportCardStatus }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${REPORT_CARD_STATUS_CLASS[status]}`}>
      {REPORT_CARD_STATUS_LABEL[status]}
    </span>
  );
}
