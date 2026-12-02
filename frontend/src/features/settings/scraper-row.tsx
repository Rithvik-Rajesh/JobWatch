import { CompanyLogo } from "@/components/company-logo";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { mainLabel, outcomeOf, sampled, type Row } from "@/features/settings/use-scrapers";

const LABELS: Record<string, string> = {
  not_added: "Not added", unavailable: "Scraper unavailable", unchecked: "Ready to check",
  checking: "Checking…", works: "Working", failed: "Check failed", paused: "Paused for fetching",
};
const TONES: Record<string, Tone> = { works: "success", failed: "danger", paused: "warning", checking: "info" };

export function ScraperRow({ row: { company, site }, busy, onCheck }: { row: Row; busy: boolean; onCheck: () => void }) {
  const check = site.check;
  const status = site.status === "checking" || site.status === "paused" ? site.status : check ? outcomeOf(site) : site.status;
  const notes = site.requestError || (check ? [check.at && new Date(check.at).toLocaleString(), sampled(check), check.reason].filter(Boolean).join(" · ") : site.reason);
  const pause = site.status === "paused" ? [check?.ok ? "Latest check passed." : "", site.pause_reason].filter(Boolean).join(" ") : "";
  const paused = site.status === "paused";
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-t px-5 py-3.5 transition-colors hover:bg-muted/60 md:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1.5fr)_5rem]">
      <div className="flex min-w-0 items-center gap-3">
        <CompanyLogo name={company} className="size-9 text-sm" />
        <div className="min-w-0">
          <strong className="block truncate font-semibold">{company}</strong>
          <span className="text-xs text-muted-foreground">{[mainLabel(site.label), site.platform !== "none" && site.platform].filter(Boolean).join(" · ")}</span>
        </div>
      </div>
      <div><Badge tone={TONES[status] ?? "neutral"}>{LABELS[status] ?? status}</Badge></div>
      <p className="break-words text-xs text-muted-foreground">{[pause, notes].filter(Boolean).join(" · ")}</p>
      <div className="justify-self-end">
        {site.checkable && (
          <Button variant="outline" size="sm" disabled={busy} aria-label={`${paused ? "Recheck and resume" : "Check"} ${company} ${site.label}`} onClick={onCheck}>
            {paused ? "Resume" : "Check"}
          </Button>
        )}
      </div>
    </li>
  );
}
