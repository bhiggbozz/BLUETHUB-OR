import { CloudUpload, LogOut } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@bluethub/ui-kit";
import { formatBytes, usePendingUploads } from "./pending-uploads";

interface LogoutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

/**
 * Confirms sign-out. Recordings are kept in this browser's IndexedDB (logout
 * only clears tokens), so a teacher with unsent recordings is told they stay
 * here and finish uploading after signing back in on this device.
 */
export function TeacherLogoutDialog({ open, onOpenChange, onConfirm }: LogoutDialogProps) {
  const { stats } = usePendingUploads();
  const hasPending = stats.sessions > 0;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-sm rounded-2xl">
        <AlertDialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <LogOut className="size-5" />
          </div>
          <AlertDialogTitle>Log out of Bluethub?</AlertDialogTitle>
          <AlertDialogDescription>You'll need to sign in again to get back to your classes.</AlertDialogDescription>
        </AlertDialogHeader>

        {hasPending && (
          <div className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left">
            <CloudUpload className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <p className="text-[13px] leading-snug text-amber-800">
              <span className="font-semibold">
                {stats.sessions} recorded session{stats.sessions === 1 ? " hasn't" : "s haven't"} finished uploading
              </span>
              {stats.bytesWaiting > 0 && ` (${formatBytes(stats.bytesWaiting)})`}. They stay saved on this device and can be
              uploaded from Pending Uploads after you sign back in here.
            </p>
          </div>
        )}

        <AlertDialogFooter>
          <AlertDialogCancel>Stay signed in</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            Log out
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
