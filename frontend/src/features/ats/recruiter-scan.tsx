import { AlertTriangle, CheckCircle2, Eye, Lightbulb } from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { ScanHeatmap, type ScanMode } from "@/features/ats/scan-heatmap";
import type { ScanReport } from "@/features/ats/scan-types";
import { cn } from "@/lib/utils";

const ICON = { warning: AlertTriangle, tip: Lightbulb, good: CheckCircle2 };
const TONE = { warning: "text-warning", tip: "text-brand", good: "text-success" };

export function RecruiterScan({ data, report }: { data: ArrayBuffer; report: ScanReport }) {
  const [mode, setMode] = useState<ScanMode>("heat");
  const [active, setActive] = useState<number | null>(null);
  const highlight = new Set(active === null ? [] : report.flags[active].lines);
  const seen = report.lines.filter((l) => l.seen).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  return (
    <section aria-labelledby="scan-title" className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="scan-title" className="text-2xl font-extrabold">Recruiter&apos;s first {report.seconds} seconds</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            A prediction, not eye tracking: it follows TheLadders&apos; 2018 eye-tracking study (a 7.4 second first screen, most time on job titles)
            and the F-shaped reading pattern. About {Math.round(report.seen_share * 100)}% of your words are likely read.
          </p>
        </div>
        <Tabs variant="segment" label="Overlay" value={mode} onChange={setMode} items={[{ key: "heat", label: "Heatmap" }, { key: "order", label: "Reading order" }, { key: "plain", label: "Plain" }]} />
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="grid gap-2">
          <ScanHeatmap data={data} report={report} mode={mode} highlight={highlight} />
          {mode === "heat" && (
            <div className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
              <span>Skimmed past</span>
              <span className="h-2 flex-1 rounded-full" style={{ background: "linear-gradient(90deg, hsl(240 95% 50%), hsl(120 95% 45%), hsl(60 95% 50%), hsl(0 95% 50%))" }} />
              <span>Looked at first</span>
            </div>
          )}
        </div>
        <div className="sticky top-24 grid gap-3">
          {report.flags.map((flag, i) => {
            const Icon = ICON[flag.level];
            return (
              <button key={i} type="button" onClick={() => setActive(active === i ? null : i)} aria-pressed={active === i} disabled={!flag.lines.length}
                className={cn("flex gap-3 rounded-2xl border bg-card p-4 text-left transition-colors enabled:hover:border-foreground/30", active === i && "border-brand bg-soft")}>
                <Icon className={cn("mt-0.5 size-5 shrink-0", TONE[flag.level])} />
                <span>
                  <b className="block font-semibold">{flag.title}</b>
                  <span className="mt-0.5 block text-sm text-muted-foreground">{flag.detail}</span>
                  {flag.lines.length > 0 && <span className="mt-1 block text-xs font-semibold text-brand">{active === i ? "Hide on page" : "Show on page"}</span>}
                </span>
              </button>
            );
          })}
          <Card className="grid gap-2 p-4">
            <h3 className="flex items-center gap-2 font-bold"><Eye className="size-4" />What they read, in order</h3>
            <ol className="grid list-decimal gap-1 pl-5 text-sm">
              {seen.map((line) => <li key={`${line.page}-${line.y}`} className="truncate">{line.text}</li>)}
            </ol>
          </Card>
        </div>
      </div>
    </section>
  );
}
