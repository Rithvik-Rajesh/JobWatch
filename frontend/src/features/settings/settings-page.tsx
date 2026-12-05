import { Download, RefreshCw, SearchX, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { Shell } from "@/app";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { CheckRunPanel } from "@/features/settings/check-run-panel";
import { DiscordCard } from "@/features/settings/discord-card";
import { ExtensionCard } from "@/features/settings/extension-card";
import { ScheduleCard } from "@/features/settings/schedule-card";
import { ScraperRow } from "@/features/settings/scraper-row";
import { outcomeOf, useScrapers, type Outcome } from "@/features/settings/use-scrapers";
import { DOWNLOAD_REGISTRY_URL } from "@/lib/api";

const GROUPS: [Outcome, string, "success" | "danger" | "default"][] = [
  ["works", "Working", "success"], ["failed", "Failed", "danger"], ["unavailable", "Unavailable", "default"], ["pending", "Pending", "default"],
];

export function SettingsPage(shell: Shell) {
  const scrapers = useScrapers();
  const [filter, setFilter] = useState<Outcome | "all">("all");
  const [search, setSearch] = useState("");
  const { rows, run, busy } = scrapers;
  const needle = search.trim().toLowerCase();
  const visible = rows.filter(({ company, site }) => `${company} ${site.label} ${site.platform}`.toLowerCase().includes(needle) && (filter === "all" || outcomeOf(site) === filter));
  const checkable = rows.filter(({ site }) => site.checkable);

  return (
    <>
      <AppHeader page="settings" {...shell} />
      <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-16 pt-12 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-extrabold sm:text-5xl">Company scrapers</h1>
            <p className="mt-2 text-base text-muted-foreground">{scrapers.loaded ? `${scrapers.companyCount} companies · ${rows.length} career sites` : "Loading watchlist…"}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="ghost"><a href={DOWNLOAD_REGISTRY_URL} download><Download />Download JSON</a></Button>
            <Button variant="outline" disabled={!!busy || !rows.length} onClick={scrapers.sync} title="Add missing sites and update site definitions from the shared registry">
              <RefreshCw className={busy === "installing" ? "animate-spin" : undefined} />Sync registry
            </Button>
            <Button disabled={!!busy || !checkable.length} onClick={() => scrapers.check(checkable)}><ShieldCheck />Check all supported sites</Button>
          </div>
        </header>

        <ScheduleCard />

        <DiscordCard />

        <ExtensionCard />

        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {GROUPS.map(([key, label, tone]) => (
            <StatCard key={key} label={label} tone={tone} value={rows.filter(({ site }) => outcomeOf(site) === key).length} active={filter === key} onClick={() => setFilter(filter === key ? "all" : key)} />
          ))}
        </div>

        {run && run.items.length > 1 && <CheckRunPanel run={run} onStop={scrapers.stop} onClose={scrapers.dismissRun} />}
        <p role="status" className="text-xs text-muted-foreground empty:hidden">{scrapers.status}</p>

        <Card className="overflow-hidden" aria-label="Career sites">
          <div className="flex flex-wrap items-center gap-2.5 px-4 py-3">
            <Input type="search" aria-label="Search companies or sites" placeholder="Search companies or sites" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs flex-1" />
            <Button variant={filter === "all" ? "secondary" : "outline"} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All sites</Button>
            <span className="text-xs text-muted-foreground">{visible.length} of {rows.length} sites</span>
          </div>
          {!scrapers.loaded && !scrapers.status ? (
            <div className="grid gap-2 border-t p-4">{[0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-12" />)}</div>
          ) : visible.length ? (
            <ul>{visible.map((row) => <ScraperRow key={row.site.id} row={row} busy={!!busy} onCheck={() => scrapers.check([row], row.site.status === "paused")} />)}</ul>
          ) : (
            <Empty icon={<SearchX />} title="No sites match these filters" className="rounded-none border-0 border-t" />
          )}
        </Card>
      </main>
    </>
  );
}
