import { Building2, ChevronLeft, ChevronRight, RefreshCw, SearchX } from "lucide-react";
import { useCallback, useState } from "react";
import type { Shell } from "@/app";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { ToggleChip } from "@/components/ui/chip";
import { Empty } from "@/components/ui/empty";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { CompaniesDialog } from "@/features/companies/companies-dialog";
import { useCompanies } from "@/features/companies/use-companies";
import { FetchDialog } from "@/features/fetch/fetch-dialog";
import { useFetchRun } from "@/features/fetch/use-fetch-run";
import { JobCard } from "@/features/jobs/job-card";
import { RoleSearch } from "@/features/jobs/role-search";
import { JOB_TABS, PAGE_SIZE, useJobs, type JobTab } from "@/features/jobs/use-jobs";
import { plural } from "@/lib/format";
import { useStored } from "@/lib/storage";

export function JobsPage(shell: Shell) {
  const companies = useCompanies();
  const [tab, setTab] = useStored<JobTab>("tab", "not_applied");
  const [roles, setRoles] = useStored("roles", ["software", "data", "machine learning", "AI"]);
  const [techOnly, setTechOnly] = useStored("techOnly", true);
  const [fresher, setFresher] = useStored("fresher", false);
  const [internOnly, setInternOnly] = useStored("internOnly", false);
  const [onlySelected, setOnlySelected] = useStored("onlySel", false);
  const [page, setPage] = useState(1);
  const [picking, setPicking] = useState(false);

  const jobs = useJobs({ tab, page, roles, techOnly, fresher, internOnly, companyIds: onlySelected ? [...companies.selected].sort((a, b) => a - b) : null });
  const { reload: reloadJobs } = jobs;
  const { reload: reloadCompanies } = companies;
  const run = useFetchRun(
    useCallback((busy: boolean) => {
      reloadJobs();
      if (!busy) reloadCompanies();
    }, [reloadJobs, reloadCompanies]),
  );

  // Any filter change returns to the first page.
  const filter = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(1);
  };

  const selected = companies.selected.size;
  const all = selected > 0 && selected === companies.visible.length;
  const canFetch = selected > 0 && !run.state?.running;

  async function startFetch() {
    if (await run.start([...companies.selected])) setPicking(false);
  }

  const total = jobs.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <AppHeader page="jobs" {...shell}>
        {run.state?.started_at && (
          <Button variant="ghost" size="sm" onClick={run.show}>
            {run.state.running ? `Fetching ${run.state.done}/${run.state.total}…` : run.state.classifier_running ? `LLM checked ${run.state.llm_done}` : "Review fetch"}
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => { setPicking(true); companies.reload(); }}>
          <Building2 />
          Companies
          <span className="text-muted-foreground">{all ? "all" : `${selected}/${companies.visible.length}`}</span>
        </Button>
        <Button size="sm" disabled={!canFetch} onClick={startFetch}>
          <RefreshCw className={run.state?.running ? "animate-spin" : undefined} />
          Fetch jobs
        </Button>
      </AppHeader>

      <main className="mx-auto grid max-w-6xl gap-4 px-4 py-6 sm:px-6">
        <Notice message={run.error || companies.error || jobs.error} onDismiss={run.error ? run.clearError : undefined} />
        <RoleSearch roles={roles} onChange={filter(setRoles)} />
        <div className="flex flex-wrap items-center gap-2">
          <ToggleChip pressed={techOnly} onPressedChange={filter(setTechOnly)}>Engineering only</ToggleChip>
          <ToggleChip pressed={fresher} onPressedChange={filter(setFresher)}>Freshers only</ToggleChip>
          <ToggleChip pressed={internOnly} onPressedChange={filter(setInternOnly)}>Internships only</ToggleChip>
          <span className="ml-auto text-xs text-muted-foreground">{jobs.data && plural(total, "matching job")}</span>
        </div>
        <Tabs label="Application status" value={tab} onChange={filter(setTab)} items={JOB_TABS.map((item) => ({ ...item, count: jobs.counts[item.key] }))} />

        <div className="grid gap-2.5">
          {!jobs.data && !jobs.error && [0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-24 rounded-xl" />)}
          {jobs.data?.items.map((job) => <JobCard key={job.id} job={job} onStatus={jobs.setStatus} />)}
          {jobs.data && !jobs.data.items.length && (
            <Empty icon={<SearchX />} title="No matching jobs" description="Try removing a keyword or filter, or fetch new jobs." />
          )}
        </div>

        {pages > 1 || page > 1 ? (
          <div className="flex items-center justify-between">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setPage(page - 1); window.scrollTo(0, 0); }}><ChevronLeft />Previous</Button>
            <span className="text-xs text-muted-foreground">Page {page} of {pages}</span>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => { setPage(page + 1); window.scrollTo(0, 0); }}>Next<ChevronRight /></Button>
          </div>
        ) : null}
      </main>

      <CompaniesDialog open={picking} onClose={() => setPicking(false)} companies={companies} onlySelected={onlySelected} onOnlySelected={filter(setOnlySelected)} canFetch={canFetch} onFetch={startFetch} />
      <FetchDialog run={run} />
    </>
  );
}
