import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft, Menu } from "lucide-react";
import { Button } from "@bluethub/ui-kit";

interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: LucideIcon;
  /** Opens the mobile sidebar; the menu button only shows below lg. */
  onMenu?: () => void;
  onBack?: () => void;
  actions?: ReactNode;
}

/** Brand page header (chestnut; softened in dark mode) used across admin/teacher pages. */
export function PageHeader({ title, description, icon: Icon, onMenu, onBack, actions }: PageHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-3 bg-chestnut px-4 py-4 sm:px-6 sm:py-5 dark:bg-chestnut/20">
      <div className="flex min-w-0 items-center gap-3">
        {onMenu && (
          <button type="button" onClick={onMenu} className="shrink-0 text-white lg:hidden" aria-label="Open navigation">
            <Menu className="h-5 w-5" />
          </button>
        )}
        {Icon && (
          <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white lg:flex">
            <Icon className="h-4.5 w-4.5" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold text-white">{title}</h1>
          {description && <p className="hidden truncate text-xs text-white/70 sm:block">{description}</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {actions}
        {onBack && (
          <Button
            variant="outline"
            size="sm"
            onClick={onBack}
            className="border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
          >
            <ArrowLeft /> Back
          </Button>
        )}
      </div>
    </header>
  );
}

export default PageHeader;
