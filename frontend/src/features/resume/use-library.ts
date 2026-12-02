import { useCallback, useEffect, useState } from "react";
import type { ResumeContent } from "@/features/resume/types";
import { api, errorMessage } from "@/lib/api";

/** The stored profile and project library. New resumes copy the profile; projects are picked from the library. */
export function useLibrary() {
  const [library, setLibrary] = useState<ResumeContent | null>(null);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    try {
      const value = await api<ResumeContent>("/resume/library");
      setLibrary(value);
      setSaved(JSON.stringify(value));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const dirty = library !== null && JSON.stringify(library) !== saved;

  return {
    library,
    dirty,
    busy,
    error,
    notice,
    clearError: () => setError(""),
    edit: (patch: Partial<ResumeContent>) => {
      setNotice("");
      setLibrary((current) => current && { ...current, ...patch });
    },
    discard: () => library && setLibrary(JSON.parse(saved)),
    save: async () => {
      setBusy(true);
      try {
        await api("/resume/library", { method: "PUT", body: JSON.stringify(library) });
        setSaved(JSON.stringify(library));
        setNotice("Saved");
        setError("");
      } catch (e) {
        setError(errorMessage(e));
      } finally {
        setBusy(false);
      }
    },
  };
}

export type Library = ReturnType<typeof useLibrary>;
