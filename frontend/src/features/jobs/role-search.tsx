import { Plus, Search } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { Chip } from "@/components/ui/chip";

const PRESETS = ["software", "developer", "SDE", "data", "machine learning", "AI", "backend", "frontend", "full stack", "intern"];
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function RoleSearch({ roles, onChange }: { roles: string[]; onChange: (roles: string[]) => void }) {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);

  function add(value: string) {
    const role = value.trim();
    if (role && !roles.some((existing) => same(existing, role))) onChange([...roles, role]);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add(draft);
      setDraft("");
    } else if (event.key === "Backspace" && !draft && roles.length) onChange(roles.slice(0, -1));
  }

  return (
    <div>
      <div onClick={() => input.current?.focus()} className="flex flex-wrap items-center gap-1.5 rounded-xl border border-input bg-card px-3 py-2 shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
        <Search className="size-4 text-muted-foreground" />
        {roles.map((role) => (
          <Chip key={role} onRemove={() => onChange(roles.filter((other) => other !== role))}>{role}</Chip>
        ))}
        <input ref={input} aria-label="Role keywords" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={keyDown} placeholder="Add role keywords and press Enter…" className="h-7 min-w-44 flex-1 bg-transparent outline-none placeholder:text-muted-foreground" />
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {PRESETS.filter((preset) => !roles.some((role) => same(role, preset))).map((preset) => (
          <button key={preset} type="button" onClick={() => add(preset)} className="flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-xs text-muted-foreground hover:border-primary/50 hover:text-primary">
            <Plus className="size-3" />
            {preset}
          </button>
        ))}
        {roles.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="px-2 py-1 text-xs text-muted-foreground underline-offset-4 hover:underline">Clear keywords</button>
        )}
      </div>
    </div>
  );
}
