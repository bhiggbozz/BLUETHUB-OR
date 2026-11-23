import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluethub/ui-kit";
import { cn } from "@/lib/utils";

export interface FormSelectOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

interface FormSelectProps {
  /** `""`, `null` or `undefined` = nothing selected (shows the placeholder). */
  value: string | null | undefined;
  onValueChange: (value: string) => void;
  options: FormSelectOption[];
  placeholder?: string;
  /** Shown as a disabled row when `options` is empty. */
  emptyMessage?: string;
  disabled?: boolean;
  /** Classes for the trigger (the closed control). */
  className?: string;
  contentClassName?: string;
  id?: string;
  name?: string;
  "aria-label"?: string;
}

/**
 * Drop-in replacement for a native `<select>` built on the ui-kit (shadcn /
 * Radix) Select. Handles the two things that differ from a native select:
 * Radix items can't have an empty-string value (so `""` means "show the
 * placeholder"), and an empty option list needs an explicit disabled row.
 */
export function FormSelect({
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  emptyMessage = "No options available",
  disabled,
  className,
  contentClassName,
  id,
  name,
  "aria-label": ariaLabel,
}: FormSelectProps) {
  const items = options.filter((o) => o.value !== "");

  return (
    <Select value={value ?? ""} onValueChange={onValueChange} disabled={disabled} name={name}>
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        className={cn("h-11 w-full rounded-xl border-slate-200 bg-white text-left text-sm text-slate-700 shadow-none", className)}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent position="popper" sideOffset={4} className={cn("max-h-72 rounded-xl", contentClassName)}>
        {items.length === 0 ? (
          <SelectItem value="__form-select-empty__" disabled>
            {emptyMessage}
          </SelectItem>
        ) : (
          items.map((o) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled} className="rounded-lg py-2">
              {o.label}
            </SelectItem>
          ))
        )}
      </SelectContent>
    </Select>
  );
}

export default FormSelect;
