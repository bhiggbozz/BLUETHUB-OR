import { Link } from "react-router-dom";
import { AtSign, BadgeCheck, CalendarDays, GraduationCap, KeyRound, Mail, School, UserRound, Users } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@bluethub/ui-kit";
import { useAuthContext } from "@/contexts/auth-context";
import { cn } from "@/lib/utils";
import { PageHeader } from "../component/ui/primitives";
import { subjectHue } from "../component/ui/subject-visual";
import { useStudentIdentity } from "../component/shell/use-student-identity";
import StudentQrCard from "./student-qr-card";

/** Read-only profile from the signed-in account. Details are managed by the school. */
const Profile = () => {
  const { user } = useAuthContext();
  const me = useStudentIdentity();

  const rows = [
    { icon: UserRound, label: "Full name", value: me.fullName },
    { icon: AtSign, label: "Username", value: user?.userName || "—" },
    { icon: Mail, label: "Email", value: user?.emailAddress || "Not provided" },
    { icon: GraduationCap, label: "Class", value: me.className || "Not assigned" },
    { icon: Users, label: "Guardian", value: user?.guardianName || "Not provided" },
    { icon: School, label: "School", value: me.school?.schoolName || "—" },
    {
      icon: CalendarDays,
      label: "Member since",
      value: user?.createdDate ? new Date(user.createdDate).toLocaleDateString(undefined, { month: "long", year: "numeric" }) : "—",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader eyebrow="Account" title="My profile" />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <section className="st-card overflow-hidden">
            <div className="h-24 bg-gradient-to-r from-[#2a36a8] via-[#4F61E8] to-[#8a97ff]" />
            <div className="-mt-10 flex flex-col gap-4 px-5 pb-5 sm:flex-row sm:items-end">
              <Avatar className="size-20 ring-4 ring-[var(--st-surface)]">
                {me.profileImage && <AvatarImage src={me.profileImage} alt="" className="object-cover" />}
                <AvatarFallback className="bg-[#4F61E8] text-xl font-semibold text-white">{me.initials}</AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <h2 className="st-display truncate text-xl font-semibold capitalize text-[var(--st-text)]">{me.fullName}</h2>
                <p className="text-sm text-[var(--st-subtle)]">
                  {me.className ?? "Student"}
                  {me.school?.schoolName ? ` · ${me.school.schoolName}` : ""}
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold",
                  user?.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
                )}
              >
                <BadgeCheck className="size-3.5" />
                {user?.isActive ? "Active account" : "Inactive account"}
              </span>
            </div>
          </section>

          <section className="st-card p-5">
            <div className="mb-3 flex items-baseline justify-between">
              <h3 className="text-[15px] font-semibold text-[var(--st-text)]">Details</h3>
              <span className="text-xs text-[var(--st-subtle)]">Managed by your school</span>
            </div>
            <dl className="divide-y divide-[var(--st-line)]">
              {rows.map((r) => (
                <div key={r.label} className="flex items-center gap-3 py-3">
                  <r.icon className="size-4 shrink-0 text-[var(--st-faint)]" />
                  <dt className="w-32 shrink-0 text-sm text-[var(--st-subtle)]">{r.label}</dt>
                  <dd className="min-w-0 flex-1 truncate text-right text-sm font-medium text-[var(--st-text)] sm:text-left">{r.value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 rounded-xl bg-[var(--st-sunken)] px-3.5 py-2.5 text-xs text-[var(--st-subtle)]">
              Something wrong here? Ask your school administrator to update it.
            </p>
          </section>

          <section className="st-card p-5">
            <h3 className="mb-3 text-[15px] font-semibold text-[var(--st-text)]">
              Subjects <span className="st-num ml-1 text-sm font-normal text-[var(--st-subtle)]">{me.subjects.length}</span>
            </h3>
            {me.subjects.length === 0 ? (
              <p className="text-sm text-[var(--st-subtle)]">No subjects assigned yet.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {me.subjects.map((s) => (
                  <Link
                    key={s.subjectId}
                    to={`/student/my-course/${s.subjectId}`}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-[var(--st-sunken)] px-3 text-sm text-[var(--st-text)] ring-1 ring-[var(--st-line)] transition-colors hover:ring-[#4F61E8]/40"
                  >
                    <span className={cn("size-2.5 rounded-full bg-gradient-to-br", subjectHue(s.subjectId))} />
                    {s.subjectName}
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <StudentQrCard />
          <Link to="/student/Settings" className="st-card st-card-interactive flex items-center gap-3 p-4">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
              <KeyRound className="size-[18px]" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-[var(--st-text)]">Change password</span>
              <span className="block text-xs text-[var(--st-subtle)]">In Settings</span>
            </span>
          </Link>
        </aside>
      </div>
    </div>
  );
};

export default Profile;
