import { useCallback, useEffect, useRef, useState } from "react";
import type { ResumeContent, ResumeOut, ResumeSummary } from "@/features/resume/types";
import { api, apiBlob, errorMessage } from "@/lib/api";

interface Draft {
  content: ResumeContent;
  label: string;
  current: ResumeOut | null; // null until a new resume is first saved
}

/** Saved resumes, and the one open in the editor with its live PDF preview. */
export function useDraft() {
  const [resumes, setResumes] = useState<ResumeSummary[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saved, setSaved] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const request = useRef(0);

  const refresh = useCallback(() => api<ResumeSummary[]>("/resumes").then(setResumes).catch((e) => setError(errorMessage(e))), []);
  useEffect(() => void refresh(), [refresh]);

  // Re-render the preview shortly after typing stops; only the newest render is shown.
  const content = draft?.content;
  useEffect(() => {
    if (!content) return;
    const id = ++request.current;
    const timer = window.setTimeout(async () => {
      setRendering(true);
      try {
        const blob = await apiBlob("/resume/preview", { method: "POST", body: JSON.stringify(content) });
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

  const dirty = draft !== null && (draft.current === null || JSON.stringify(draft.content) !== saved);

  async function run(action: () => Promise<void>, done = "") {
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

  function close() {
    setDraft(null);
    setPreview(null);
    setNotice("");
  }

  return {
    resumes, draft, preview, rendering, busy, error, notice, dirty,
    clearError: () => setError(""),
    edit: (patch: Partial<ResumeContent>) => setDraft((d) => d && { ...d, content: { ...d.content, ...patch } }),
    rename: (label: string) => setDraft((d) => d && { ...d, label }),
    close,
    /** A new resume: the whole profile, but no projects until you pick them. */
    start: (profile: ResumeContent) => {
      setDraft({ content: { ...profile, projects: [] }, label: "", current: null });
      setSaved("");
      setNotice("");
    },
    open: (id: number) =>
      run(async () => {
        const resume = await api<ResumeOut>(`/resumes/${id}`);
        setDraft({ content: resume.content, label: resume.label, current: resume });
        setSaved(JSON.stringify(resume.content));
      }),
    save: (asCopy = false) =>
      run(async () => {
        if (!draft) return;
        const body = JSON.stringify({ label: draft.label, content: draft.content });
        const resume = draft.current && !asCopy
          ? await api<ResumeOut>(`/resumes/${draft.current.id}`, { method: "PUT", body })
          : await api<ResumeOut>("/resumes", { method: "POST", body });
        setDraft({ content: resume.content, label: resume.label, current: resume });
        setSaved(JSON.stringify(resume.content));
        await refresh();
      }, `Saved “${draft?.label}”`),
    remove: (id: number) =>
      run(async () => {
        await api(`/resumes/${id}`, { method: "DELETE" });
        if (draft?.current?.id === id) close();
        await refresh();
      }, "Resume deleted"),
  };
}

export type Drafts = ReturnType<typeof useDraft>;
