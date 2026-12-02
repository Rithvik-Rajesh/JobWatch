import { ChevronRight } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

interface Props extends Omit<ComponentProps<"details">, "title"> {
  title: React.ReactNode;
  aside?: React.ReactNode;
}

export function Disclosure({ title, aside, children, className, ...props }: Props) {
  return (
    <details className={cn("group rounded-2xl border bg-card", className)} {...props}>
      <summary className="flex list-none items-center gap-2.5 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" />
        <span className="min-w-0 flex-1 font-medium">{title}</span>
        {aside}
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}
