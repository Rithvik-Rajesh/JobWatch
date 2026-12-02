import { motion } from "motion/react";
import { useId } from "react";
import { num } from "@/lib/format";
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
  const id = useId();
  return (
    <div role="group" aria-label={label} className={cn("flex max-w-full gap-1", segment ? "w-fit flex-wrap rounded-3xl bg-muted p-1" : "overflow-x-auto [scrollbar-width:none]")}>
      {items.map((item) => {
        const active = item.key === value;
        return (
          <button
            key={item.key}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item.key)}
            className={cn(
              "relative flex items-center gap-2 whitespace-nowrap rounded-full font-semibold transition-colors",
              segment ? "px-3 py-1 text-xs" : "px-4 py-2 text-sm",
              active ? (segment ? "text-primary-foreground" : "text-foreground") : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && <motion.span layoutId={id} transition={{ type: "spring", stiffness: 450, damping: 35 }} className={cn("absolute inset-0 rounded-full", segment ? "bg-primary shadow-sm" : "bg-secondary")} />}
            <span className="relative">{item.label}</span>
            {item.count != null && <span className={cn("relative text-xs tabular-nums", active && segment ? "opacity-70" : "text-muted-foreground")}>{num(item.count)}</span>}
          </button>
        );
      })}
    </div>
  );
}
