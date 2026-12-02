import { NumberTicker } from "@/components/motion/number-ticker";
import { cn } from "@/lib/utils";

/** A 0–100 score as a ring, coloured by band. */
export function ScoreRing({ value, label, className }: { value: number; label: string; className?: string }) {
  const r = 52;
  const length = 2 * Math.PI * r;
  const tone = value >= 75 ? "text-success" : value >= 50 ? "text-warning" : "text-destructive";
  return (
    <div className={cn("relative grid size-40 place-items-center", className)} role="img" aria-label={`${label}: ${value} out of 100`}>
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round" className={cn("stroke-current transition-[stroke-dashoffset] duration-700", tone)}
          strokeDasharray={length} strokeDashoffset={length * (1 - value / 100)} />
      </svg>
      <div className="text-center">
        <b className={cn("block text-4xl font-extrabold tracking-tight", tone)}><NumberTicker value={value} startOnView={false} duration={0.7} /></b>
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}
