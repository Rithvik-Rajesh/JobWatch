import { LoaderCircle, Save } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Sticks to the bottom of the screen while there are unsaved changes. */
export function SaveBar({ dirty, busy, notice, onSave, onDiscard, what }: { dirty: boolean; busy: boolean; notice: string; onSave: () => void; onDiscard: () => void; what: string }) {
  if (!dirty) return notice ? <p role="status" className="px-1 text-xs font-medium text-success">{notice}</p> : null;
  return (
    <div className="sticky bottom-4 z-20 flex items-center gap-3 rounded-full border bg-card/90 py-2 pl-5 pr-2 shadow-xl shadow-black/10 backdrop-blur">
      <span className="flex-1 text-sm font-semibold">Unsaved changes to your {what}</span>
      <Button variant="ghost" size="sm" disabled={busy} onClick={onDiscard}>Discard</Button>
      <Button size="sm" disabled={busy} onClick={onSave}>{busy ? <LoaderCircle className="animate-spin" /> : <Save />}Save</Button>
    </div>
  );
}
