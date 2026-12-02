import { useEffect, useState } from "react";
import { StatusDot } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { CheckRun } from "@/features/settings/use-scrapers";
import { duration } from "@/lib/format";
import { cn } from "@/lib/utils";

const CELL = { waiting: "bg-muted", checking: "bg-primary border-primary animate-pulse motion-reduce:animate-none", works: "bg-success border-success", failed: "bg-destructive border-destructive" };

export function CheckRunPanel({ run, onStop, onClose }: { run: CheckRun; onStop: () => void; onClose: () => void }) {
  const [now, setNow] = useState(Date.now);
  const running = !run.finishedAt;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const count = (state: string) => run.items.filter((item) => item.state === state).length;
  const works = count("works");
  const failed = count("failed");
  const done = works + failed;
  const total = run.items.length;
  const current = run.items.find((item) => item.state === "checking");
  const elapsed = Math.max(0, (run.finishedAt ?? now) - run.startedAt);
  const eta = running && done ? ` · about ${duration((elapsed / done) * (total - done))} left` : "";
  const recent = run.items.filter((item) => item.finishedAt).sort((a, b) => b.finishedAt - a.finishedAt).slice(0, 6);

  return (
    <Card className="grid gap-3 p-4" aria-label="Site check progress">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-[15px] font-semibold">
          {running ? (run.stopping ? "Stopping after this site…" : `Checking sites · ${done} of ${total}`) : `${run.stopped ? "Stopped" : "Finished"} · ${done} of ${total} sites checked`}
        </h2>
        <span className="mr-auto text-xs text-muted-foreground">{duration(elapsed)} elapsed{eta}</span>
        {running ? <Button variant="outline" size="sm" disabled={run.stopping} onClick={onStop}>Stop</Button> : <Button variant="ghost" size="sm" onClick={onClose}>Close</Button>}
      </div>
      <Progress label="Sites checked" total={total} className="h-2" segments={[{ value: works, className: "bg-success" }, { value: failed, className: "bg-destructive" }]} />
      <p className="text-xs text-muted-foreground">{works} working · {failed} failed · {total - done} remaining</p>
      {current && <p className="text-[13px]">Now checking <strong>{current.company}</strong> <span className="text-muted-foreground">{current.label}</span></p>}
      <div aria-hidden="true" className="flex flex-wrap gap-1">
        {run.items.map((item) => <i key={item.id} title={`${item.company} · ${item.label}: ${item.state}${item.note ? ` · ${item.note}` : ""}`} className={cn("size-3.5 rounded-[3px] border", CELL[item.state])} />)}
      </div>
      {recent.length > 0 && (
        <ul aria-label="Latest results" className="grid gap-1.5 text-xs">
          {recent.map((item) => (
            <li key={item.id} className="flex min-w-0 items-center gap-2">
              <StatusDot tone={item.state === "works" ? "success" : "danger"} />
              <strong>{item.company}</strong>
              <span className="truncate text-muted-foreground">{item.note}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
