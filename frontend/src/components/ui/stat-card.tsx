import { NumberTicker } from "@/components/motion/number-ticker";
import { num } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  /** Numbers roll into place; anything else is shown as given. */
  value: number | React.ReactNode;
  tone?: "default" | "success" | "danger";
  active?: boolean;
  onClick?: () => void;
}

export function StatCard({ label, value, tone = "default", active, onClick }: Props) {
  const Root = onClick ? "button" : "div";
  return (
    <Root
      {...(onClick ? { type: "button" as const, onClick, "aria-pressed": active } : {})}
      className={cn("rounded-3xl border border-transparent bg-muted px-5 py-4 text-left", onClick && "transition-all hover:-translate-y-0.5 hover:border-foreground/15", active && "border-foreground bg-card hover:border-foreground")}
    >
      <b className={cn("block text-3xl font-bold leading-tight tracking-tight tabular-nums", tone === "success" && "text-success", tone === "danger" && "text-destructive")}>
        {typeof value === "number" ? <NumberTicker value={value} format={num} startOnView={false} duration={0.6} /> : value}
      </b>
      <span className="block text-[13px] font-medium text-muted-foreground">{label}</span>
    </Root>
  );
}
