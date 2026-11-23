import { useState } from "react";
import { AxiosError } from "axios";
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle, Input, Label } from "@bluethub/ui-kit";
import { AlertCircle, Loader2, UsersRound } from "lucide-react";
import { groupService } from "@/services/groups";

function extractMsg(err: unknown, fallback: string): string {
  return err instanceof AxiosError
    ? err.response?.data?.responseMessage ?? err.response?.data?.message ?? err.message ?? fallback
    : (err as Error).message ?? fallback;
}

interface CreateGroupDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (groupId: string) => void;
}

const CreateGroupDialog = ({ open, onOpenChange, onCreated }: CreateGroupDialogProps) => {
  const [name, setName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleClose = (isOpen: boolean) => {
    if (!isOpen) {
      setName("");
      setErrorMsg("");
    }
    onOpenChange(isOpen);
  };

  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setErrorMsg("Give your group a name.");
      return;
    }
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await groupService.createGroup({ name: trimmed });
      setName("");
      onCreated(res.data.data.groupId);
    } catch (err) {
      setErrorMsg(extractMsg(err, "Failed to create group."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-sm rounded-2xl p-0 overflow-hidden">
        <DialogHeader className="px-5 pt-5 pb-1">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
              <UsersRound className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold text-[var(--st-text)]">New study group</DialogTitle>
              <p className="text-xs text-[var(--st-subtle)]">Your classroom is set automatically.</p>
            </div>
          </div>
        </DialogHeader>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="new-group-name" className="text-sm font-medium text-[var(--st-text)]">
              Group name
            </Label>
            <Input
              value={name}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
              id="new-group-name"
              autoFocus
              maxLength={80}
              placeholder="e.g. Chemistry Study Squad"
              className="h-11 rounded-xl text-sm"
              onKeyDown={(e: React.KeyboardEvent) => {
                if (e.key === "Enter") void handleSubmit();
              }}
            />
            <p className="text-xs text-[var(--st-subtle)]">
              Your class teacher approves new groups. You can invite classmates once it's approved.
            </p>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-600 rounded-lg px-3 py-2.5 text-xs">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <Button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="h-11 w-full rounded-xl bg-[#4F61E8] text-sm font-semibold text-white hover:bg-[#3246C5]"
          >
            {submitting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
            {submitting ? "Creating…" : "Create group"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CreateGroupDialog;
