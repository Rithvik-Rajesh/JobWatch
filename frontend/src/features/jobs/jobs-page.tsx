import { Building2, Pause, Play, RefreshCw, SearchX } from "lucide-react";
import { useCallback, useState } from "react";
import type { Shell } from "@/app";
import { AppHeader } from "@/components/layout/app-header";
import { NumberTicker } from "@/components/motion/number-ticker";
import { Button } from "@/components/ui/button";
import { ToggleChip } from "@/components/ui/chip";
import { Empty } from "@/components/ui/empty";
import { Notice } from "@/components/ui/notice";
import { Pagination } from "@/components/ui/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs } from "@/components/ui/tabs";
import { CompaniesDialog } from "@/features/companies/companies-dialog";
import { useCompanies } from "@/features/companies/use-companies";
import { FetchDialog } from "@/features/fetch/fetch-dialog";
import { useFetchRun } from "@/features/fetch/use-fetch-run";
import { JobCard } from "@/features/jobs/job-card";
import { RoleSearch } from "@/features/jobs/role-search";
import {
  JOB_TABS,
  PAGE_SIZE,
  useJobs,
  type JobTab,
} from "@/features/jobs/use-jobs";
import { num, plural } from "@/lib/format";
import { useStored } from "@/lib/storage";

export function JobsPage(shell: Shell) {
  const companies = useCompanies();
  const [tab, setTab] = useStored<JobTab>("tab", "not_applied");
  const [roles, setRoles] = useStored("roles", [
    "software",
    "data",
    "machine learning",
    "AI",
  ]);
  const [techOnly, setTechOnly] = useStored("techOnly", true);
  const [fresher, setFresher] = useStored("fresher", false);
  const [internOnly, setInternOnly] = useStored("internOnly", false);
  const [onlySelected, setOnlySelected] = useStored("onlySel", false);
  const [page, setPage] = useState(1);
  const [picking, setPicking] = useState(false);

  const jobs = useJobs({
    tab,
    page,
    roles,
    techOnly,
    fresher,
    internOnly,
    companyIds: onlySelected
      ? [...companies.selected].sort((a, b) => a - b)
      : null,
  });
  const { reload: reloadJobs } = jobs;
  const { reload: reloadCompanies } = companies;
  const run = useFetchRun(
    useCallback(
      (busy: boolean) => {
        reloadJobs();
        if (!busy) reloadCompanies();
      },
      [reloadJobs, reloadCompanies],
    ),
  );

  // Any filter change returns to the first page.
  const filter =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };

  const total = jobs.data?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (jobs.data && page > lastPage) setPage(lastPage);

  const selected = companies.selected.size;
  const all = selected > 0 && selected === companies.visible.length;
  const canFetch = selected > 0 && !run.state?.running;

  async function startFetch() {
    if (await run.start([...companies.selected])) setPicking(false);
  }

  return (
    <>
      <AppHeader page="jobs" {...shell}>
        {run.state?.started_at && (
          <Button variant="ghost" size="sm" onClick={run.show}>
            {run.state.running
              ? `${run.state.paused ? "Paused" : "Fetching"} ${run.state.done}/${run.state.total}…`
              : run.state.classifier_running
                ? `LLM checked ${run.state.llm_done}`
                : "Review fetch"}
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setPicking(true);
            companies.reload();
          }}
        >
          <Building2 />
          <span className="max-sm:sr-only">Companies</span>
          <span className="text-muted-foreground">
            {all ? "all" : `${selected}/${companies.visible.length}`}
          </span>
        </Button>
        <Button size="sm" disabled={!canFetch} onClick={startFetch}>
          <RefreshCw
            className={
              run.state?.running && !run.state.paused
                ? "animate-spin"
                : undefined
            }
          />
          Fetch jobs
        </Button>
        {run.state?.running && (
          <Button
            variant="outline"
            size="sm"
            onClick={run.state.paused ? run.resume : run.pause}
          >
            {run.state.paused ? <Play /> : <Pause />}
            {run.state.paused ? "Resume" : "Pause"}
          </Button>
        )}
      </AppHeader>

      <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-16 sm:px-6">
        <section className="relative pb-2 pt-12 text-center sm:pt-16">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -top-24 -z-10 mx-auto h-80 max-w-3xl rounded-full bg-brand/20 blur-[100px]"
          />
          {tab === "not_applied" && (
            <>
              <h1 className="text-balance text-4xl font-extrabold leading-[1.05] sm:text-6xl">
                {jobs.data ? (
                  <NumberTicker
                    value={total}
                    format={num}
                    startOnView={false}
                    className="align-bottom text-brand"
                  />
                ) : (
                  <span className="text-brand">…</span>
                )}{" "}
                {total === 1 ? "role" : "roles"} worth a look.
              </h1>
              <p className="mx-auto mb-8 mt-4 max-w-md text-base text-muted-foreground">
                Fresh openings from{" "}
                {plural(companies.visible.length, "company", "companies")},
                straight from their career pages.
              </p>
            </>
          )}
          <div className="mx-auto max-w-3xl">
            <RoleSearch roles={roles} onChange={filter(setRoles)} />
          </div>
        </section>
        <Notice
          message={run.error || companies.error || jobs.error}
          onDismiss={run.error ? run.clearError : undefined}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
          <Tabs
            label="Application status"
            value={tab}
            onChange={filter(setTab)}
            items={JOB_TABS.map((item) => ({
              ...item,
              count: jobs.counts[item.key],
            }))}
          />
          <div className="flex flex-wrap gap-2">
            <ToggleChip
              pressed={techOnly}
              onPressedChange={filter(setTechOnly)}
            >
              Engineering
            </ToggleChip>
            <ToggleChip pressed={fresher} onPressedChange={filter(setFresher)}>
              Freshers
            </ToggleChip>
            <ToggleChip
              pressed={internOnly}
              onPressedChange={filter(setInternOnly)}
            >
              Internships
            </ToggleChip>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {!jobs.data &&
            !jobs.error &&
            [0, 1, 2, 3, 4, 5].map((index) => (
              <Skeleton key={index} className="h-80 rounded-3xl" />
            ))}
          {jobs.data?.items.map((job, index) => (
            <JobCard
              key={job.id}
              job={job}
              index={index}
              onStatus={jobs.setStatus}
            />
          ))}
          {jobs.data && !jobs.data.items.length && (
            <Empty
              className="col-span-full"
              icon={<SearchX />}
              title="No matching jobs"
              description="Try removing a keyword or filter, or fetch new jobs."
            />
          )}
        </div>

        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          onChange={(next) => {
            setPage(next);
            window.scrollTo(0, 0);
          }}
        />
      </main>

      <CompaniesDialog
        open={picking}
        onClose={() => setPicking(false)}
        companies={companies}
        onlySelected={onlySelected}
        onOnlySelected={filter(setOnlySelected)}
        canFetch={canFetch}
        onFetch={startFetch}
      />
      <FetchDialog run={run} />
    </>
  );
}
