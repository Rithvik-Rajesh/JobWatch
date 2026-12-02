import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import type { ClassifierConfig, FetchState } from "@/lib/types";

/** Owns the current fetch run: polling, the review window and the fresher classifier settings. */
export function useFetchRun(onProgress: (busy: boolean) => void) {
  const [state, setState] = useState<FetchState | null>(null);
  const [config, setConfig] = useState<ClassifierConfig | null>(null);
  const [open, setOpen] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [runId, setRunId] = useState(0);
  const timer = useRef<number>(undefined);
  const notify = useRef(onProgress);
  notify.current = onProgress;

  const fail = (cause: unknown) => setError(errorMessage(cause));

  const poll = useCallback(async () => {
    window.clearTimeout(timer.current);
    try {
      const next = await api<FetchState>("/fetch-all");
      setState(next);
      if (!next.started_at) return;
      const busy = next.running || next.classifier_running;
      notify.current(busy);
      if (busy) timer.current = window.setTimeout(poll, 1500);
    } catch (cause) {
      fail(cause);
    }
  }, []);

  useEffect(() => {
    api<{ value: ClassifierConfig }>("/settings/fresher_classifier").then((response) => setConfig(response.value)).catch(fail);
    poll();
    return () => window.clearTimeout(timer.current);
  }, [poll]);

  const attempt = async (action: () => Promise<unknown>) => {
    try {
      setError("");
      await action();
      return true;
    } catch (cause) {
      fail(cause);
      return false;
    }
  };

  const save = () => api("/settings/fresher_classifier", { method: "PUT", body: JSON.stringify({ ...config, prompt: config?.prompt.trim() }) });

  return {
    state,
    config,
    open,
    error,
    saved,
    runId,
    clearError: () => setError(""),
    show: () => { setOpen(true); poll(); },
    hide: () => setOpen(false),
    editConfig: (next: ClassifierConfig) => { setConfig(next); setSaved(false); },
    saveConfig: () => attempt(async () => { await save(); setSaved(true); }),
    start: (companyIds: number[]) =>
      attempt(async () => {
        await api("/fetch-all", { method: "POST", body: JSON.stringify({ company_ids: companyIds }) });
        setRunId((value) => value + 1);
        setOpen(true);
        await poll();
      }),
    runRules: () => attempt(async () => { await save(); setState(await api<FetchState>("/fetch-all/preliminary", { method: "POST" })); notify.current(false); }),
    runModel: () => attempt(async () => { await save(); await api("/fetch-all/classify", { method: "POST" }); await poll(); }),
  };
}

export type FetchRun = ReturnType<typeof useFetchRun>;
