import { cn } from "@/lib/utils";

export interface Segment {
  value: number;
  className: string;
}

/** One bar for both a plain percentage and a multi-outcome run. */
export function Progress({ segments, total, label, className }: { segments: Segment[]; total: number; label: string; className?: string }) {
  const done = segments.reduce((sum, segment) => sum + segment.value, 0);
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className={cn("flex h-1.5 overflow-hidden rounded-full bg-secondary", className)}>
      {segments.map((segment, index) => (
        <span key={index} className={cn("h-full transition-[width] duration-300", segment.className)} style={{ width: `${total ? (100 * segment.value) / total : 0}%` }} />
      ))}
    </div>
  );
}
