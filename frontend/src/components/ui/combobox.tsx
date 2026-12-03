import { Check, ChevronsUpDown, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface ComboOption {
  value: string;
  label: string;
  hint?: string; // shown muted under the label, and searched too
  group?: string;
}

interface Props {
  options: ComboOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  label: string; // accessible name
  placeholder?: string;
  searchPlaceholder?: string;
  empty?: string;
  /** Called with the search text, for options loaded from the server. Filtering is then left to the caller. */
  onSearch?: (query: string) => void;
  loading?: boolean;
  className?: string;
}

/** A searchable dropdown (shadcn's combobox pattern: Popover + Command). */
export function Combobox({ options, value, onChange, label, placeholder = "Choose…", searchPlaceholder = "Search…", empty = "Nothing found.", onSearch, loading, className }: Props) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  const groups = [...new Set(options.map((o) => o.group ?? ""))];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} aria-label={label} className={cn("h-10 w-full justify-between bg-card px-4 font-semibold", !selected && "text-muted-foreground", className)}>
          <span className="truncate">{selected ? selected.label : placeholder}</span>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-64 rounded-2xl p-0" align="start">
        <Command shouldFilter={!onSearch}>
          <CommandInput placeholder={searchPlaceholder} onValueChange={onSearch} />
          <CommandList>
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Searching…</div>
            ) : (
              <CommandEmpty>{empty}</CommandEmpty>
            )}
            {groups.map((group) => (
              <CommandGroup key={group || "all"} heading={group || undefined}>
                {options.filter((o) => (o.group ?? "") === group).map((o) => (
                  <CommandItem key={o.value} value={`${o.label} ${o.hint ?? ""} ${o.value}`} onSelect={() => { onChange(o.value === value ? null : o.value); setOpen(false); }}>
                    <Check className={cn("text-brand", o.value === value ? "opacity-100" : "opacity-0")} />
                    <span className="min-w-0">
                      <span className="block truncate">{o.label}</span>
                      {o.hint && <span className="block truncate text-xs text-muted-foreground">{o.hint}</span>}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
