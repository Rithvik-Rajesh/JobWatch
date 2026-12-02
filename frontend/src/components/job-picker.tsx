import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import type { JobList } from "@/lib/types";

export interface PickedJob {
  id: number;
  label: string;
}

/** Search the jobs JobWatch has stored and pick one. */
export function JobPicker({ value, onChange }: { value: PickedJob | null; onChange: (job: PickedJob | null) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<JobList["items"]>([]);
  useEffect(() => {
    if (query.trim().length < 2) return setResults([]);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: query.trim(), tab: "all", page_size: "8", page: "1" });
      api<JobList>(`/jobs?${params}`).then((data) => setResults(data.items)).catch(() => setResults([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  if (value)
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-muted p-3">
        <span className="min-w-0 flex-1 truncate font-semibold">{value.label}</span>
        <Button variant="ghost" size="xs" onClick={() => onChange(null)}>Change</Button>
      </div>
    );
  return (
    <div className="grid gap-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Search your jobs" placeholder="Search jobs by title, company or skill" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
      </div>
      {results.length > 0 && (
        <ul className="grid max-h-64 gap-1 overflow-auto">
          {results.map((job) => (
            <li key={job.id}>
              <button type="button" onClick={() => onChange({ id: job.id, label: `${job.title} · ${job.company.name}` })} className="w-full rounded-xl px-3 py-2 text-left hover:bg-muted">
                <span className="block truncate font-semibold">{job.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{job.company.name} · {job.location_text || "India"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim().length >= 2 && !results.length && <p className="px-1 text-xs text-muted-foreground">No jobs match.</p>}
    </div>
  );
}

