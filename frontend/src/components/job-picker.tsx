import { useEffect, useState } from "react";
import { Combobox } from "@/components/ui/combobox";
import { api } from "@/lib/api";
import type { JobList } from "@/lib/types";

export interface PickedJob {
  id: number;
  label: string;
}

type Item = JobList["items"][number];

/** Search the jobs JobWatch has stored and pick one. With `tab`, the list starts with jobs in that tab (e.g. applied). */
export function JobPicker({ value, onChange, tab = "all", placeholder = "Search jobs by title, company or skill" }: {
  value: PickedJob | null;
  onChange: (job: PickedJob | null) => void;
  tab?: "all" | "applied";
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = query.trim();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ tab, page_size: "20", page: "1", scope: "all" });
      if (q) params.set("q", q);
      else if (tab === "all") return setItems([]);
      setLoading(true);
      api<JobList>(`/jobs?${params}`).then((data) => setItems(data.items)).catch(() => setItems([])).finally(() => setLoading(false));
    }, q ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [query, tab]);

  const options = items.map((job) => ({ value: String(job.id), label: `${job.title} · ${job.company.name}`, hint: [job.status?.label, job.location_text].filter(Boolean).join(" · ") }));
  if (value && !options.some((o) => o.value === String(value.id))) options.unshift({ value: String(value.id), label: value.label, hint: "" });

  return (
    <Combobox
      label="Job"
      options={options}
      value={value ? String(value.id) : null}
      onChange={(id) => onChange(id ? { id: Number(id), label: options.find((o) => o.value === id)!.label } : null)}
      onSearch={setQuery}
      loading={loading}
      placeholder={tab === "applied" ? "Pick a job you applied to" : "Pick a job"}
      searchPlaceholder={placeholder}
      empty={query.trim() || tab !== "all" ? "No jobs match." : "Type to search your jobs."}
    />
  );
}
