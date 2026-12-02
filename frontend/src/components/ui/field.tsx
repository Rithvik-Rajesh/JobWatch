import { useId } from "react";
import { Input, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  className?: string;
}

/** A labelled text input; `multiline` switches to a growing text area. */
export function Field({ label, value, onChange, placeholder, multiline, className }: Props) {
  const id = useId();
  return (
    <div className={cn("grid gap-1", className)}>
      <label htmlFor={id} className="px-1 text-[11px] font-semibold text-muted-foreground">{label}</label>
      {multiline ? (
        <Textarea id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="field-sizing-content min-h-16 font-sans text-[13px]" />
      ) : (
        <Input id={id} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className="bg-card" />
      )}
    </div>
  );
}
