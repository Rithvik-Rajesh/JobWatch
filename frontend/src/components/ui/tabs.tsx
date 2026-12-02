import { cn } from "@/lib/utils";

export interface TabItem<K extends string> {
  key: K;
  label: string;
  count?: number;
}

interface Props<K extends string> {
  items: TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
  variant?: "underline" | "segment";
  label: string;
}

export function Tabs<K extends string>({ items, value, onChange, variant = "underline", label }: Props<K>) {
  const segment = variant === "segment";
  return (
    <div role="group" aria-label={label} className={cn("flex", segment ? "w-fit flex-wrap gap-0.5 rounded-lg border bg-muted p-0.5" : "gap-6 overflow-x-auto overflow-y-hidden shadow-[inset_0_-1px_0_var(--border)]")}>
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item.key)}
            className={cn(
              "flex items-center gap-1.5 whitespace-nowrap font-medium transition-colors",
              segment
                ? cn("rounded-md px-2.5 py-1 text-xs", active ? "bg-card text-primary shadow-xs" : "text-muted-foreground hover:text-foreground")
                : cn("border-b-2 px-0.5 py-2.5", active ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"),
            )}
          >
            {item.label}
            {item.count != null && (
              <span className={cn("rounded-full text-[11px] tabular-nums", !segment && "px-1.5", !segment && (active ? "bg-soft" : "bg-secondary"))}>{item.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
