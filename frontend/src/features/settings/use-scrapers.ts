import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { plural } from "@/lib/format";
import type { ScraperCheck, ScraperCompany, ScraperSite } from "@/lib/types";

export type Outcome = "works" | "failed" | "unavailable" | "pending";

export function outcomeOf(site: ScraperSite): Outcome {
  if (site.status === "paused") return "unavailable";
  if (site.check) return site.check.ok ? "works" : "failed";
  return site.status === "unavailable" ? "unavailable" : "pending";
}

export const mainLabel = (label: string) => (label === "main" ? "Main site" : label);
const sampled = (check?: ScraperCheck | null) => (check?.sampled != null ? `${check.sampled} listings sampled` : "");

export interface RunItem {
  id: number;
  company: string;
  label: string;
  state: "waiting" | "checking" | "works" | "failed";
  note: string;
  finishedAt: number;
}

export interface CheckRun {
  items: RunItem[];
  startedAt: number;
  finishedAt: number | null;
  stopping: boolean;
  stopped: boolean;
}

export interface Row {
  company: string;
  site: ScraperSite;
}

export function useScrapers() {
  const [companies, setCompanies] = useState<ScraperCompany[] | null>(null);
  const [run, setRun] = useState<CheckRun | null>(null);
  const [busy, setBusy] = useState<"checking" | "installing" | null>(null);
  const [status, setStatus] = useState("");
  const stopRequested = useRef(false);

  const load = useCallback(async () => setCompanies(await api<ScraperCompany[]>("/settings/scrapers")), []);
  useEffect(() => {
    load().catch((cause) => setStatus(errorMessage(cause)));
  }, [load]);

  // Leaving the page ends a bulk check after the site in flight.
  useEffect(() => () => void (stopRequested.current = true), []);

  const rows: Row[] = (companies ?? []).flatMap(({ company, sites }) => sites.map((site) => ({ company, site })));

  const patchSite = (id: number, patch: Partial<ScraperSite>) =>
    setCompanies((list) => list && list.map((entry) => ({ ...entry, sites: entry.sites.map((site) => (site.id === id ? { ...site, ...patch } : site)) })));

  async function check(targets: Row[], resume = false) {
    if (busy) return;
    setBusy("checking");
    stopRequested.current = false;
    const startedAt = Date.now();
    const items: RunItem[] = targets.map(({ company, site }) => ({ id: site.id, company, label: mainLabel(site.label), state: "waiting", note: "", finishedAt: 0 }));
    const publish = (extra: Partial<CheckRun> = {}) =>
      setRun({ items: [...items], startedAt, finishedAt: null, stopping: stopRequested.current, stopped: false, ...extra });
    let done = 0;
    let requestErrors = 0;
    let stopped = false;
    try {
      for (const [index, { site }] of targets.entries()) {
        if (stopRequested.current) {
          stopped = true;
          break;
        }
        items[index] = { ...items[index], state: "checking" };
        patchSite(site.id, { status: "checking" });
        publish();
        setStatus(`Checked ${done} of ${targets.length} sites`);
        let result: ScraperCheck | null = null;
        let failure: string | null = null;
        try {
          result = await api<ScraperCheck>(`/settings/scrapers/${site.id}/check${resume ? "?resume=true" : ""}`, { method: "POST" });
        } catch (cause) {
          failure = errorMessage(cause);
          requestErrors++;
        }
        patchSite(site.id, { check: result ?? site.check, requestError: failure, status: resume && result?.resumed ? "unchecked" : site.status });
        items[index] = { ...items[index], state: result?.ok ? "works" : "failed", note: failure || [sampled(result), result?.reason].filter(Boolean).join(" · "), finishedAt: Date.now() };
        done++;
      }
      const suffix = stopped ? ` · stopped, ${targets.length - done} not checked` : "";
      setStatus((requestErrors ? `${done - requestErrors} of ${done} checks completed · ${requestErrors} request errors` : `Finished checking ${plural(done, "site")}`) + suffix);
    } finally {
      publish({ finishedAt: Date.now(), stopped });
      setBusy(null);
    }
  }

  async function sync() {
    setBusy("installing");
    try {
      const result = await api<{ companies_created: number; sites_created: number; sites_updated: number }>("/settings/scrapers/install?sync=true", { method: "POST" });
      setStatus(`Registry synced · ${result.companies_created} companies added · ${result.sites_created} sites added · ${result.sites_updated} sites updated`);
      await load();
    } catch (cause) {
      setStatus(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  return {
    loaded: companies !== null,
    companyCount: companies?.length ?? 0,
    rows,
    run,
    busy,
    status,
    check,
    sync,
    stop: () => { stopRequested.current = true; setRun((current) => current && { ...current, stopping: true }); },
    dismissRun: () => setRun(null),
  };
}

export type Scrapers = ReturnType<typeof useScrapers>;
export { sampled };
