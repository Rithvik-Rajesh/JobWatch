import { X } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Chip({ className, children, onRemove, ...props }: ComponentProps<"span"> & { onRemove?: () => void }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full bg-soft px-2.5 py-1 text-xs font-medium text-primary", className)} {...props}>
      {children}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove ${String(children)}`} className="-mr-1 rounded-full p-0.5 hover:bg-primary/15">
          <X className="size-3" />
        </button>
      )}
    </span>
  );
}

/** A pill that switches a filter on and off. */
export function ToggleChip({ pressed, onPressedChange, children }: { pressed: boolean; onPressedChange: (next: boolean) => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={() => onPressedChange(!pressed)}
      className={cn(
        "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
        pressed ? "border-primary/40 bg-soft text-primary" : "bg-card text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
