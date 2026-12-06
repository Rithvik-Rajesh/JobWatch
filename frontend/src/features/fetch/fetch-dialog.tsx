import { Pause, Play } from "lucide-react";
import { Badge, StatusDot, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Dialog } from "@/components/ui/dialog";
import { Disclosure } from "@/components/ui/disclosure";
import { Notice } from "@/components/ui/notice";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { FresherReview } from "@/features/fetch/fresher-review";
import type { FetchRun } from "@/features/fetch/use-fetch-run";
import { duration, num, plural } from "@/lib/format";
import type { Activity, SiteResult } from "@/lib/types";
import { cn } from "@/lib/utils";

const tone = (status: string): Tone => (status === "succeeded" ? "success" : status === "failed" ? "danger" : "warning");
const RANK: Partial<Record<Tone, number>> = { danger: 0, warning: 1, success: 2 };
const STAGES: Record<string, string> = { fetching_jd: "Fetching JD", classifying: "Checking", classified: "Classified", stored: "Stored", llm_classifying: "Checking", llm_classified: "Classified" };

function Issue({ result }: { result: SiteResult }) {
  const kind = tone(result.status);
  return (
    <div className={cn("flex items-center gap-2.5 rounded-lg border px-4 py-2.5", kind === "danger" ? "border-destructive/30 bg-destructive/10" : "border-warning/30 bg-warning/10")}>
      <StatusDot tone={kind} />
      <b className="font-semibold">{result.site}</b>
      <span className="min-w-0 break-words text-muted-foreground">{result.error || (result.status === "failed" ? "Fetch failed" : `Finished with status “${result.status}”`)}</span>
    </div>
  );
}

function ActivityRow({ item }: { item: Activity }) {
  const verdict = item.stage.endsWith("classified") ? (item.verdict === true ? "Fresher" : item.verdict === false ? "Not fresher" : "Unclear") : "";
  return (
    <li title={item.reason} className="grid grid-cols-[6rem_minmax(0,1fr)_auto] gap-2.5 rounded-md bg-muted px-2.5 py-1.5 text-xs">
      <span className="text-muted-foreground">{STAGES[item.stage] || item.stage}</span>
      <span className="truncate"><b>{item.title || "Job"}</b> · {item.site}</span>
      <span>{[item.provider, verdict].filter(Boolean).join(" · ")}</span>
    </li>
  );
}

export function FetchDialog({ run }: { run: FetchRun }) {
  const state = run.state;
  if (!state?.started_at) return null;

  const failed = state.sites.filter((site) => site.status === "failed").length;
  const stored = state.stored_jobs ?? state.new_jobs;
  const elapsed = (state.finished_at ? Date.parse(state.finished_at) : Date.now()) - Date.parse(state.started_at);
  const sites = [...state.sites].sort((a, b) => RANK[tone(a.status)]! - RANK[tone(b.status)]! || b.new - a.new || a.site.localeCompare(b.site));
  const busy = state.running || state.classifier_running;

  return (
    <Dialog
      open={run.open}
      onClose={run.hide}
      title={state.running ? (state.paused ? "Fetch paused" : "Fetching jobs") : "Last fetch"}
      description={`${plural(state.total, "site")} · ${duration(elapsed)}`}
      aside={
        <div className="flex items-center gap-2">
          {state.running && (
            <Button variant="outline" size="sm" onClick={state.paused ? run.resume : run.pause}>
              {state.paused ? <Play /> : <Pause />}
              {state.paused ? "Resume" : "Pause"}
            </Button>
          )}
          <Badge tone={state.running ? (state.paused ? "warning" : "info") : "success"}>{state.running ? `${Math.round((100 * state.done) / (state.total || 1))}%` : "Finished"}</Badge>
        </div>
      }
      toolbar={<Progress label="Sites fetched" total={state.total} segments={[{ value: state.done, className: state.running ? "bg-primary" : "bg-success" }]} className="mx-5 mb-4" />}
    >
      <div className="grid gap-4">
        <Notice message={run.error} onDismiss={run.clearError} />
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-5">
          <StatCard label="Sites done" value={`${state.done}/${state.total}`} />
          <StatCard label="Jobs retrieved" value={state.jobs_found} />
          <StatCard label="India jobs seen" value={state.india_jobs} />
          <StatCard label="New jobs stored" value={stored} tone={stored ? "success" : "default"} />
          <StatCard label="Sites failed" value={failed} tone={failed ? "danger" : "default"} />
        </div>

        {state.paused && (
          <p className="text-sm text-muted-foreground">
            Paused. {state.current.length ? "The sites being scraped now will finish; " : ""}no new sites start until you resume.
          </p>
        )}

        {state.current.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-muted-foreground">Scraping now</span>
            {state.current.map((label) => <Chip key={label}>{label}</Chip>)}
          </div>
        )}

        {sites.filter((site) => tone(site.status) !== "success").map((site) => <Issue key={site.site} result={site} />)}

        {(busy || state.activity.length > 0) && (
          <Disclosure key={String(busy)} title="Live job and AI activity" open={busy || undefined}>
            <ul className="grid max-h-56 gap-1.5 overflow-auto">
              {[...state.activity].reverse().map((item, index) => <ActivityRow key={index} item={item} />)}
              {!state.activity.length && <li className="text-xs text-muted-foreground">Waiting for the first job…</li>}
            </ul>
          </Disclosure>
        )}

        {state.pending.length > 0 && (
          <Disclosure title={`Waiting (${state.pending.length})`}>
            <div className="flex flex-wrap gap-1.5">{state.pending.map((label) => <Badge key={label}>{label}</Badge>)}</div>
          </Disclosure>
        )}

        {sites.length > 0 && (
          <Disclosure title={`Completed sites (${sites.length})`} aside={<span className="hidden text-xs text-muted-foreground sm:inline">India jobs per site · new in green</span>}>
            <ul className="grid max-h-72 grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-x-6 overflow-auto">
              {sites.map((site) => (
                <li key={site.site} title={site.error || site.status} className="flex items-center gap-2.5 border-b py-1.5 text-[13px]">
                  <StatusDot tone={tone(site.status)} />
                  <span className="min-w-0 flex-1 truncate">{site.site}</span>
                  {site.new > 0 && <b className="text-xs text-success">+{site.new}</b>}
                  <span className="text-xs tabular-nums text-muted-foreground">{site.status === "failed" ? "failed" : num(site.in_scope)}</span>
                </li>
              ))}
            </ul>
          </Disclosure>
        )}

        <FresherReview key={run.runId} run={run} state={state} />
      </div>
    </Dialog>
  );
}
