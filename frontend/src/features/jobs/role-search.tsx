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
      <div onClick={() => input.current?.focus()} className="flex flex-wrap items-center gap-2 rounded-[28px] border border-input bg-card py-2.5 pl-5 pr-3 text-left shadow-xl shadow-black/5 transition-shadow focus-within:border-ring focus-within:ring-4 focus-within:ring-ring/20">
        <Search className="size-5 text-muted-foreground" />
        {roles.map((role) => (
          <Chip key={role} onRemove={() => onChange(roles.filter((other) => other !== role))}>{role}</Chip>
        ))}
        <input ref={input} aria-label="Role keywords" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={keyDown} placeholder="Add role keywords and press Enter…" className="h-9 min-w-44 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground" />
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-1.5">
        {PRESETS.filter((preset) => !roles.some((role) => same(role, preset))).map((preset) => (
          <button key={preset} type="button" onClick={() => add(preset)} className="flex items-center gap-1 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-soft hover:text-brand">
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
