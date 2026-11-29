import { useState } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Check, Eye, EyeOff, KeyRound, Loader2, LogOut, Palette, ShieldCheck, UserRound, X } from "lucide-react";
import { Link } from "react-router-dom";
import { Label } from "@bluethub/ui-kit";
import { useAuthContext } from "@/contexts/auth-context";
import { authService } from "@/services/auth";
import { Hashing } from "@/utils";
import { newPasswordSchema } from "@/utils/validate";
import { cn } from "@/lib/utils";
import { PageHeader } from "../component/ui/primitives";
import { AppearancePicker } from "@/component/shared/theme-toggle";

type PasswordForm = { hashPassword: string; password: string; confirmPassword: string };

// Mirrors the student rules in utils/validate (newPasswordSchema).
const RULES = [
  { label: "At least 8 characters", test: (v: string) => v.length >= 8 },
  { label: "At least one letter", test: (v: string) => /[A-Za-z]/.test(v) },
  { label: "At least one number", test: (v: string) => /\d/.test(v) },
];

function PasswordField({
  id,
  label,
  error,
  autoComplete,
  registration,
}: {
  id: string;
  label: string;
  error?: string;
  autoComplete: string;
  registration: UseFormRegisterReturn;
}) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <Label htmlFor={id} className="mb-1.5 block text-sm font-medium text-[var(--st-text)]">
        {label}
      </Label>
      <div className="relative">
        <input
          id={id}
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          {...registration}
          className={cn(
            "h-11 w-full rounded-xl border bg-white pl-3.5 pr-11 text-sm text-[var(--st-text)] outline-none transition-colors focus:ring-2",
            error ? "border-rose-300 focus:ring-rose-200" : "border-[var(--st-line)] focus:border-[#4F61E8]/50 focus:ring-[#4F61E8]/15"
          )}
        />
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--st-subtle)] hover:bg-[var(--st-sunken)]"
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

const StudentSettings = () => {
  const { user } = useAuthContext();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors },
  } = useForm<PasswordForm>({ resolver: yupResolver(newPasswordSchema) });

  const newPassword = watch("password", "");

  const onSubmit = async (data: PasswordForm) => {
    if (!user?.userName) {
      toast.error("We couldn't find your username. Please sign in again.");
      return;
    }
    setSaving(true);
    setSaved(false);
    try {
      const res = await authService.updatePassword({
        currentHashPassword: await Hashing(data.hashPassword),
        hashPassword: await Hashing(data.password),
        username: user.userName,
        deviceIp: "",
        deviceType: /Mobi|Android/i.test(navigator.userAgent) ? "Mobile" : "Desktop",
      });
      if (res.data?.status && res.data.status !== "successful") {
        throw new Error(res.data.responseMessage || "Password not changed.");
      }
      reset();
      setSaved(true);
      toast.success("Password changed");
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.responseMessage ?? err.response?.data?.message ?? "Couldn't change your password."
          : err instanceof Error
            ? err.message
            : "Couldn't change your password.";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader eyebrow="Account" title="Settings" description="Choose how Bluethub looks and manage how you sign in." />

      <div className="space-y-5">
        <section className="st-card p-5 sm:p-6">
          <div className="mb-5 flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
              <Palette className="size-5" />
            </span>
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--st-text)]">Appearance</h2>
              <p className="text-sm text-[var(--st-subtle)]">Saved on this device. You can also switch with the sun/moon button in the top bar.</p>
            </div>
          </div>
          <AppearancePicker />
        </section>

        <section className="st-card p-5 sm:p-6">
          <div className="mb-5 flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
              <KeyRound className="size-5" />
            </span>
            <div>
              <h2 className="text-[15px] font-semibold text-[var(--st-text)]">Change password</h2>
              <p className="text-sm text-[var(--st-subtle)]">Use something you don't use anywhere else.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <PasswordField id="current-password" label="Current password" autoComplete="current-password" error={errors.hashPassword?.message} registration={register("hashPassword")} />
            </div>
            <PasswordField id="new-password" label="New password" autoComplete="new-password" error={errors.password?.message} registration={register("password")} />
            <PasswordField id="confirm-password" label="Confirm new password" autoComplete="new-password" error={errors.confirmPassword?.message} registration={register("confirmPassword")} />

            <ul className="grid gap-1.5 sm:col-span-2 sm:grid-cols-3" aria-label="Password requirements">
              {RULES.map((r) => {
                const ok = r.test(newPassword);
                return (
                  <li key={r.label} className={cn("flex items-center gap-2 text-xs", ok ? "text-emerald-700" : "text-[var(--st-subtle)]")}>
                    <span className={cn("flex size-4 items-center justify-center rounded", ok ? "bg-emerald-500 text-white" : "bg-[var(--st-sunken)] ring-1 ring-[var(--st-line)]")}>
                      {ok ? <Check className="size-3" /> : <X className="size-2.5 text-[var(--st-faint)]" />}
                    </span>
                    {r.label}
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center gap-3 sm:col-span-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#4F61E8] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#3246C5] disabled:opacity-60"
              >
                {saving && <Loader2 className="size-4 animate-spin" />}
                {saving ? "Saving…" : "Update password"}
              </button>
              {saved && (
                <span role="status" className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                  <ShieldCheck className="size-4" />
                  Password updated
                </span>
              )}
            </div>
          </form>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <Link to="/student/profile" className="st-card st-card-interactive flex items-center gap-3 p-4">
            <span className="flex size-10 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
              <UserRound className="size-[18px]" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-[var(--st-text)]">Profile & attendance QR</span>
              <span className="block text-xs text-[var(--st-subtle)]">Your details and printable QR code</span>
            </span>
          </Link>
          <div className="st-card flex items-center gap-3 p-4">
            <span className="flex size-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <LogOut className="size-[18px]" />
            </span>
            <span className="text-sm text-[var(--st-muted)]">
              To sign out, use <strong className="text-[var(--st-text)]">Log out</strong> in the account menu at the top right.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
};

export default StudentSettings;
