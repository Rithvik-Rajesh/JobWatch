import { cn } from "@/lib/utils";

interface Props {
  label: string;
  value: React.ReactNode;
  tone?: "default" | "success" | "danger";
  active?: boolean;
  onClick?: () => void;
}

export function StatCard({ label, value, tone = "default", active, onClick }: Props) {
  const Root = onClick ? "button" : "div";
  return (
    <Root
      {...(onClick ? { type: "button" as const, onClick, "aria-pressed": active } : {})}
      className={cn("rounded-xl border bg-card px-4 py-3 text-left", onClick && "transition-colors hover:border-primary/40", active && "border-primary bg-soft")}
    >
      <b className={cn("block text-2xl font-semibold tabular-nums tracking-tight", tone === "success" && "text-success", tone === "danger" && "text-destructive")}>{value}</b>
      <span className="block text-xs text-muted-foreground">{label}</span>
    </Root>
  );
}
