import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function Notice({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  if (!message) return null;
  return (
    <div role="alert" className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-destructive">
      <span className="flex-1">{message}</span>
      {onDismiss && (
        <Button variant="ghost" size="icon-xs" onClick={onDismiss} aria-label="Dismiss">
          <X />
        </Button>
      )}
    </div>
  );
}
