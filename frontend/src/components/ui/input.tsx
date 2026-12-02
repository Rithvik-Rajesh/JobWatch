import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const field =
  "w-full border border-transparent bg-muted px-4 outline-none transition-shadow placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(field, "h-9 rounded-full", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(field, "rounded-2xl min-h-32 resize-y py-2 font-mono text-xs leading-relaxed", className)} {...props} />;
}
