import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiBlob, errorMessage } from "@/lib/api";
import type { ResumeContent, ResumeOut, ResumeSummary } from "@/features/resume/types";

const json = (body: unknown) => ({ body: JSON.stringify(body) });

/** The resume being edited, its live PDF preview, the saved resumes and the library they start from. */
export function useResume() {
  const [content, setContent] = useState<ResumeContent | null>(null);
  const [saved, setSaved] = useState("");  // JSON of the last saved or loaded state, to spot unsaved edits
  const [current, setCurrent] = useState<ResumeOut | null>(null);
  const [label, setLabel] = useState("");
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const request = useRef(0);

  const refreshList = useCallback(() => api<ResumeSummary[]>("/resumes").then(setResumes).catch((e) => setError(errorMessage(e))), []);

  const loadLibrary = useCallback(async () => {
    const library = await api<ResumeContent>("/resume/library");
    setContent(library);
    setSaved(JSON.stringify(library));
    setCurrent(null);
    setLabel("");
  }, []);

  useEffect(() => {
    loadLibrary().catch((e) => setError(errorMessage(e)));
    refreshList();
  }, [loadLibrary, refreshList]);

  // Re-render the preview shortly after typing stops; only the newest render is shown.
  useEffect(() => {
    if (!content) return;
    const id = ++request.current;
    const timer = window.setTimeout(async () => {
      setRendering(true);
      try {
        const blob = await apiBlob("/resume/preview", { method: "POST", ...json(content) });
        if (id !== request.current) return;
        setPreview((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(blob);
        });
        setError("");
      } catch (e) {
        if (id === request.current) setError(errorMessage(e));
      } finally {
        if (id === request.current) setRendering(false);
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [content]);

  const dirty = content !== null && JSON.stringify(content) !== saved;

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    setNotice("");
    try {
      await action();
      setNotice(done);
      setError("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return {
    content, label, current, resumes, preview, rendering, busy, error, notice, dirty,
    setContent, setLabel,
    clearError: () => setError(""),
    open: (id: number | null) =>
      run(async () => {
        if (id === null) return loadLibrary();
        const resume = await api<ResumeOut>(`/resumes/${id}`);
        setCurrent(resume);
        setLabel(resume.label);
        setContent(resume.content);
        setSaved(JSON.stringify(resume.content));
      }, ""),
    save: (asCopy = false) =>
      run(async () => {
        const body = json({ label, content });
        const resume = current && !asCopy
          ? await api<ResumeOut>(`/resumes/${current.id}`, { method: "PUT", ...body })
          : await api<ResumeOut>("/resumes", { method: "POST", ...body });
        setCurrent(resume);
        setSaved(JSON.stringify(resume.content));
        await refreshList();
      }, `Saved “${label}” to storage`),
    saveLibrary: () =>
      run(async () => {
        await api("/resume/library", { method: "PUT", ...json(content) });
        if (!current) setSaved(JSON.stringify(content));
      }, "Library updated. New resumes will start from this version."),
    remove: () =>
      run(async () => {
        if (!current) return;
        await api(`/resumes/${current.id}`, { method: "DELETE" });
        await refreshList();
        await loadLibrary();
      }, "Resume deleted"),
  };
}
