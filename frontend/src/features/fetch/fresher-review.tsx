import { Inbox } from "lucide-react";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { Empty } from "@/components/ui/empty";
import { Pagination } from "@/components/ui/pagination";
import { Tabs } from "@/components/ui/tabs";
import { RulesEditor } from "@/features/fetch/rules-editor";
import type { FetchRun } from "@/features/fetch/use-fetch-run";
import type { FetchState, ReviewJob, Verdict } from "@/lib/types";

const PAGE_SIZE = 25;

type Filter = "all" | "pre_yes" | "pre_no" | "pre_none" | "llm_yes" | "llm_no" | "llm_none";

const MATCH: Record<Filter, (job: ReviewJob) => boolean> = {
  all: () => true,
  pre_yes: (job) => job.preliminary?.verdict === true,
  pre_no: (job) => job.preliminary?.verdict === false,
  pre_none: (job) => job.preliminary == null,
  llm_yes: (job) => job.llm?.verdict === true,
  llm_no: (job) => job.llm?.verdict === false,
  llm_none: (job) => job.llm != null && job.llm.verdict == null,
};

const GROUPS: { label: string; tabs: [Filter, string][] }[] = [
  { label: "New", tabs: [["all", "All"]] },
  { label: "By rules", tabs: [["pre_yes", "Fresher"], ["pre_no", "Not fresher"], ["pre_none", "Unmarked"]] },
  { label: "By LLM", tabs: [["llm_yes", "Fresher"], ["llm_no", "Not fresher"], ["llm_none", "Unclear"]] },
];

function VerdictBadge({ result }: { result: Verdict | null }) {
  if (!result) return <Badge>Unmarked</Badge>;
  if (result.verdict === true) return <Badge tone="success" title={result.reason}>Fresher</Badge>;
  if (result.verdict === false) return <Badge tone="danger" title={result.reason}>Not fresher</Badge>;
  return <Badge tone="warning" title={result.reason}>Unclear</Badge>;
}

function ReviewRow({ job }: { job: ReviewJob }) {
  const result = job.llm || job.preliminary;
  return (
    <Disclosure
      title={<><span className="block">{job.title}</span><span className="block text-xs font-normal text-muted-foreground">{job.company} · {job.location || "Location unavailable"}</span></>}
      aside={<>{result?.provider && <span className="hidden text-xs text-muted-foreground sm:inline">{result.provider}</span>}<VerdictBadge result={result} /></>}
    >
      <p className="text-xs text-muted-foreground">{result?.reason || (job.llm_status === "running" ? "Model is checking this job…" : "Not classified yet")}</p>
      <h4 className="mb-1.5 mt-3 text-xs font-semibold">Fetched job description</h4>
      <div className="max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-3 text-xs leading-relaxed">{job.description || "No job description was returned by the source."}</div>
    </Disclosure>
  );
}

export function FresherReview({ run, state }: { run: FetchRun; state: FetchState }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [page, setPage] = useState(1);
  const filters = useRef<HTMLDivElement>(null);
  // Several postings can resolve to one job. Repeated ids would break React's keys and leave stale rows behind.
  const jobs = [...new Map(state.jobs.map((job) => [job.job_id, job])).values()];
  const busy = state.running || state.classifier_running;
  const matching = jobs.filter(MATCH[filter]);
  // Rules or the model can shrink the current filter, so never stay past its last page.
  const current = Math.min(page, Math.max(1, Math.ceil(matching.length / PAGE_SIZE)));

  function pick(next: Filter) {
    setFilter(next);
    setPage(1);
  }

  function turn(next: number) {
    setPage(next);
    filters.current?.scrollIntoView({ block: "start" });
  }

  return (
    <section className="grid gap-3 border-t pt-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <h3 className="text-[15px] font-semibold">Fresher review</h3>
          <p className="text-xs text-muted-foreground">
            {jobs.length ? `${jobs.length} new · ${state.rules_checked} decided by rules · ${state.ai_checked} AI calls` : "Checks the new jobs from this fetch for fresher eligibility."}
          </p>
        </div>
        {jobs.length > 0 && (
          <>
            <Button size="sm" disabled={busy} onClick={run.runRules}>1. Run rules</Button>
            <Button size="sm" variant="outline" disabled={busy || !jobs.some(MATCH.pre_none)} onClick={run.runModel}>
              {state.classifier_running ? `Checking with LLM… ${state.llm_done}` : "2. Check unmarked with LLM"}
            </Button>
          </>
        )}
      </div>

      {jobs.length > 0 && (
        <div ref={filters} className="flex scroll-mt-2 flex-wrap gap-4">
          {GROUPS.map((group) => (
            <div key={group.label} className="grid gap-1">
              <span className="text-[11px] font-semibold text-muted-foreground">{group.label}</span>
              <Tabs variant="segment" label={group.label} value={filter} onChange={pick} items={group.tabs.map(([key, label]) => ({ key, label, count: jobs.filter(MATCH[key]).length }))} />
            </div>
          ))}
        </div>
      )}

      {matching.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((job) => <ReviewRow key={job.job_id} job={job} />)}
      <Pagination page={current} pageSize={PAGE_SIZE} total={matching.length} onChange={turn} />
      {!matching.length && (
        <Empty
          icon={<Inbox />}
          title={jobs.length ? "No jobs in this filter" : state.running ? "No new jobs yet" : "Nothing new to review"}
          description={jobs.length ? "Pick another filter above." : state.running ? "New jobs appear here as sites finish." : "This fetch stored no new India jobs."}
        />
      )}
      <RulesEditor run={run} />
    </section>
  );
}
