import { useCallback, useEffect, useMemo, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { read, useStored, write } from "@/lib/storage";
import type { Company } from "@/lib/types";

/** The fetchable companies, which of them are selected, and which the user hid from the picker. */
export function useCompanies() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selection, setSelection] = useState<number[] | null>(() => read<number[] | null>("selected", null));
  const [removedIds, setRemovedIds] = useStored<number[]>("removedCompanies", []);
  const [error, setError] = useState("");

  const reload = useCallback(() => {
    api<Company[]>("/fetch/companies")
      .then((list) => {
        setCompanies(list);
        setError("");
      })
      .catch((cause) => setError(errorMessage(cause)));
  }, []);
  useEffect(reload, [reload]);

  const removed = useMemo(() => new Set(removedIds), [removedIds]);
  const visible = useMemo(() => companies.filter((company) => !removed.has(company.id)), [companies, removed]);
  // Until the user has chosen, every visible company is selected.
  const selected = useMemo(
    () => new Set(visible.map((company) => company.id).filter((id) => !selection || selection.includes(id))),
    [visible, selection],
  );

  const select = useCallback((ids: Iterable<number>) => {
    const next = [...ids];
    write("selected", next);
    setSelection(next);
  }, []);

  function toggle(id: number) {
    select(selected.has(id) ? [...selected].filter((other) => other !== id) : [...selected, id]);
  }

  function toggleRemoved(id: number) {
    if (removed.has(id)) setRemovedIds(removedIds.filter((other) => other !== id));
    else {
      setRemovedIds([...removedIds, id]);
      select([...selected].filter((other) => other !== id));
    }
  }

  return { all: companies, visible, selected, removed, error, reload, select, toggle, toggleRemoved };
}

export type Companies = ReturnType<typeof useCompanies>;
