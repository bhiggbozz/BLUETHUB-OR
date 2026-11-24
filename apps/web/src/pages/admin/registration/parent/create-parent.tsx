import { useState } from "react";
import { Link } from "react-router-dom";
import { AxiosError } from "axios";
import { ArrowRight, Loader2, Mail, UserPlus } from "lucide-react";
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from "@bluethub/ui-kit";
import { parentService, type CreateParentData } from "@/services/parent";
import StudentMultiSelect from "@/component/student-multi-select";
import { MAX_STUDENTS_PER_PARENT, Notice, ParentPageShell, extractMsg } from "./shared";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CreateParentPage = () => {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (next.size >= MAX_STUDENTS_PER_PARENT) return prev;
        next.add(id);
      }
      return next;
    });
  };

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [invalidStudentIds, setInvalidStudentIds] = useState<string[]>([]);
  const [result, setResult] = useState<{ data: CreateParentData; name: string; email: string } | null>(null);

  const emailValid = EMAIL_RE.test(email.trim());
  // Everything the backend needs, as a checklist the admin can see.
  const missing = [
    !firstName.trim() && "first name",
    !lastName.trim() && "last name",
    !emailValid && "a valid email",
    selectedStudentIds.size === 0 && "at least one student",
  ].filter(Boolean) as string[];
  const canSubmit = missing.length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setErrorMsg("");
    setInvalidStudentIds([]);
    setResult(null);
    try {
      const res = await parentService.createParent({
        parentFirstName: firstName.trim(),
        parentLastName: lastName.trim(),
        parentEmail: email.trim(),
        studentIds: Array.from(selectedStudentIds),
      });
      setResult({ data: res.data.data, name: `${firstName.trim()} ${lastName.trim()}`, email: email.trim() });
      // Reset the form so the admin can register another parent right away.
      setFirstName("");
      setLastName("");
      setEmail("");
      setEmailTouched(false);
      setSelectedStudentIds(new Set());
    } catch (err) {
      const anyErr = err as AxiosError<{ data?: { invalidStudentIds?: string[] } }>;
      setInvalidStudentIds(anyErr.response?.data?.data?.invalidStudentIds ?? []);
      setErrorMsg(extractMsg(err, "Failed to create parent."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ParentPageShell
      title="Register a parent"
      description="Create a parent account and link it to their children. Parents sign in to follow attendance and set practice quizzes."
    >
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-4">
          {result && (
            <Notice
              tone="success"
              title={
                result.data.parentCreated
                  ? `Account created for ${result.name}`
                  : `${result.name} already had an account, so the students were linked to it`
              }
            >
              {result.data.parentCreated ? (
                <p>
                  Sign-in details were emailed to {result.email}
                  {result.data.username && (
                    <>
                      {" "}· username <span className="font-mono font-semibold">{result.data.username}</span>
                    </>
                  )}
                </p>
              ) : (
                <p>No email was sent. They sign in with their existing details.</p>
              )}
              <p className="mt-1">
                {result.data.linkedStudentIds.length} student{result.data.linkedStudentIds.length === 1 ? "" : "s"} linked
                {result.data.alreadyLinkedStudentIds.length > 0 && ` · ${result.data.alreadyLinkedStudentIds.length} were already linked`}
                {" · "}
                <Link to="/admin/registration/parent/search" className="font-semibold underline underline-offset-2">
                  View in Find & manage
                </Link>
              </p>
            </Notice>
          )}

          {errorMsg && (
            <Notice tone="error" title="The parent wasn't registered">
              <p>{errorMsg}</p>
              {invalidStudentIds.length > 0 && (
                <p className="mt-1">These students couldn't be linked: {invalidStudentIds.join(", ")}</p>
              )}
            </Notice>
          )}

          <Card className="tc-card gap-0 py-0">
            <form onSubmit={handleSubmit} noValidate>
              <CardHeader className="border-b border-border py-5">
                <CardTitle className="text-sm">Parent details</CardTitle>
                <CardDescription className="text-xs">All fields are required.</CardDescription>
              </CardHeader>

              <CardContent className="space-y-5 py-5">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="parent-first" className="text-xs font-semibold">
                      First name <span className="text-destructive">*</span>
                    </Label>
                    <Input id="parent-first" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="e.g. Adaeze" autoComplete="off" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="parent-last" className="text-xs font-semibold">
                      Last name <span className="text-destructive">*</span>
                    </Label>
                    <Input id="parent-last" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="e.g. Okafor" autoComplete="off" />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="parent-email" className="text-xs font-semibold">
                    Email <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="parent-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onBlur={() => setEmailTouched(true)}
                      placeholder="parent@example.com"
                      className="pl-9"
                      aria-invalid={emailTouched && !!email && !emailValid}
                      aria-describedby="parent-email-hint"
                    />
                  </div>
                  <p id="parent-email-hint" className={`text-[11px] ${emailTouched && email && !emailValid ? "text-destructive" : "text-muted-foreground"}`}>
                    {emailTouched && email && !emailValid
                      ? "Enter a valid email address."
                      : "Their sign-in details are sent here. If this email already belongs to a parent, the students are linked to that account instead."}
                  </p>
                </div>

                <StudentMultiSelect
                  selectedIds={selectedStudentIds}
                  onToggle={toggleStudent}
                  maxStudents={MAX_STUDENTS_PER_PARENT}
                  label="Their children"
                />
              </CardContent>

              <div className="flex flex-col-reverse items-stretch gap-3 border-t border-border px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] text-muted-foreground" aria-live="polite">
                  {canSubmit ? "Ready to register." : `Still needed: ${missing.join(", ")}.`}
                </p>
                <Button type="submit" disabled={!canSubmit || submitting}>
                  {submitting ? <Loader2 className="animate-spin" /> : <UserPlus />}
                  {submitting ? "Registering..." : "Register parent"}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card className="tc-card gap-0 py-0">
            <CardHeader className="py-5">
              <CardTitle className="text-sm">What happens next</CardTitle>
            </CardHeader>
            <CardContent className="pb-5">
              <ol className="space-y-4">
                {[
                  ["New email", "A parent account is created and their sign-in details are emailed to them."],
                  ["Email already used", "Nothing new is created. The students are linked to the existing parent and no email is sent."],
                  ["After sign-in", "They see only their own children: attendance, and practice quizzes from topics taught."],
                ].map(([title, line], i) => (
                  <li key={title} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-chestnut/10 text-[11px] font-semibold text-chestnut">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-foreground">{title}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{line}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          <Card className="tc-card gap-0 py-0">
            <CardContent className="space-y-2 py-5">
              <p className="text-xs font-semibold text-foreground">Good to know</p>
              <ul className="list-disc space-y-1.5 pl-4 text-[11px] leading-relaxed text-muted-foreground">
                <li>A parent can have up to {MAX_STUDENTS_PER_PARENT} children linked.</li>
                <li>To add children to an existing parent later, use Attach students.</li>
                <li>To unlink a child or deactivate a parent, use Find & manage.</li>
              </ul>
              <Link
                to="/admin/registration/parent/search"
                className="inline-flex items-center gap-1 pt-1 text-xs font-semibold text-chestnut hover:underline"
              >
                Find & manage parents <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </CardContent>
          </Card>
        </aside>
      </div>
    </ParentPageShell>
  );
};

export default CreateParentPage;
