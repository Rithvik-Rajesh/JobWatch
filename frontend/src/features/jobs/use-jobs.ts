import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import type { JobList } from "@/lib/types";

export const JOB_TABS = [
  { key: "not_applied", label: "Not applied" },
  { key: "interested", label: "Interested" },
  { key: "applied", label: "Applied" },
  { key: "not_interested", label: "Not interested" },
  { key: "all", label: "All" },
] as const;
export type JobTab = (typeof JOB_TABS)[number]["key"];
export const PAGE_SIZE = 40;

export interface JobFilters {
  tab: JobTab;
  page: number;
  roles: string[];
  techOnly: boolean;
  fresher: boolean;
  internOnly: boolean;
  /** null = every company; an empty list = the user filtered to a selection with nothing in it. */
  companyIds: number[] | null;
}

function query(filters: JobFilters, tab: JobTab, page: number, pageSize: number) {
  const params = new URLSearchParams({ page: String(page), page_size: String(pageSize), sort: "internship_first", tab });
  filters.roles.forEach((role) => params.append("role", role));
  if (filters.techOnly) params.set("tech_only", "true");
  if (filters.internOnly) params.set("internships_only", "true");
  if (filters.fresher) params.set("fresher", "true");
  filters.companyIds?.forEach((id) => params.append("company_id", String(id)));
  return `/jobs?${params}`;
}

export function useJobs(filters: JobFilters) {
  const [data, setData] = useState<JobList | null>(null);
  const [counts, setCounts] = useState<Partial<Record<JobTab, number>>>({});
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const sequence = useRef(0);
  const key = JSON.stringify(filters);

  useEffect(() => {
    const current = ++sequence.current;
    const wanted: JobFilters = JSON.parse(key);
    if (wanted.companyIds && !wanted.companyIds.length) {
      setData({ items: [], total: 0, page: 1 });
      setCounts({});
      return;
    }
    Promise.all([
      api<JobList>(query(wanted, wanted.tab, wanted.page, PAGE_SIZE)),
      ...JOB_TABS.map((tab) => api<JobList>(query(wanted, tab.key, 1, 1))),
    ])
      .then(([list, ...totals]) => {
        if (current !== sequence.current) return;
        setData(list);
        setCounts(Object.fromEntries(JOB_TABS.map((tab, index) => [tab.key, totals[index].total])));
        setError("");
      })
      .catch((cause) => current === sequence.current && setError(errorMessage(cause)));
  }, [key, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);

  const setStatus = useCallback(
    async (id: number, status: string) => {
      try {
        await api(`/jobs/${id}/status`, { method: "PUT", body: JSON.stringify({ status }) });
        reload();
      } catch (cause) {
        setError(errorMessage(cause));
      }
    },
    [reload],
  );

  return { data, counts, error, reload, setStatus };
}
