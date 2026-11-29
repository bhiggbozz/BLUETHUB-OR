import { BellOff, CheckCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { NotificationDto } from "@/services/notifications";

const timeAgo = (iso: string) => {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

interface NotificationProps {
  items: NotificationDto[];
  unreadCount: number;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  /** Called on every tap (read or unread) so the caller can navigate to the entity it's about. */
  onOpen?: (notification: NotificationDto) => void;
}

const NotificationPanel = ({ items, unreadCount, onMarkRead, onMarkAllRead, onOpen }: NotificationProps) => {
  return (
    <div className="flex max-h-[min(70vh,520px)] flex-col">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--st-line)] px-4 py-3">
        <div>
          <p className="text-sm font-semibold text-[var(--st-text)]">Notifications</p>
          <p className="text-xs text-[var(--st-subtle)]">
            {unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up"}
          </p>
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--st-brand-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--st-brand-ink)] transition-colors hover:bg-[var(--st-brand-soft-hover)]"
          >
            <CheckCheck className="size-3.5" />
            Mark all read
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-[var(--st-brand-softer)] text-[var(--st-faint)]">
              <BellOff className="size-5" />
            </div>
            <p className="text-sm font-medium text-[var(--st-text)]">Nothing new</p>
            <p className="text-xs text-[var(--st-subtle)]">Updates from your teachers and parents will show up here.</p>
          </div>
        ) : (
          <ul className="space-y-1">
            {items.map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (!n.isRead) onMarkRead(n.id);
                    onOpen?.(n);
                  }}
                  className={cn(
                    "flex w-full gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                    n.isRead ? "hover:bg-[var(--st-sunken)]" : "bg-[var(--st-brand-softer)] hover:bg-[var(--st-brand-soft)]"
                  )}
                >
                  <span
                    aria-hidden
                    className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.isRead ? "bg-transparent" : "bg-[#4F61E8]")}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cn("truncate text-[13px]", n.isRead ? "font-medium text-[var(--st-muted)]" : "font-semibold text-[var(--st-text)]")}>
                        {n.title}
                      </span>
                      <span className="shrink-0 text-[10.5px] text-[var(--st-faint)]">{timeAgo(n.createdAt)}</span>
                    </span>
                    {n.body && <span className="mt-0.5 line-clamp-2 block text-xs text-[var(--st-subtle)]">{n.body}</span>}
                    {!n.isRead && <span className="sr-only">Unread</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default NotificationPanel;
