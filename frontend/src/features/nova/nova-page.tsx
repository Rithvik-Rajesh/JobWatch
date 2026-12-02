import { ArrowLeft, LoaderCircle, MessageSquareText, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Shell } from "@/app";
import { JobPicker, type PickedJob } from "@/components/job-picker";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Tabs } from "@/components/ui/tabs";
import { Meter, NovaChat } from "@/features/nova/nova-chat";
import type { Session, SessionSummary, Turn } from "@/features/nova/types";
import type { ResumeSummary } from "@/features/resume/types";
import { api, errorMessage } from "@/lib/api";
import { navigate } from "@/lib/router";

const post = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });

function Setup({ onStart, busy }: { onStart: (body: Record<string, unknown>) => void; busy: boolean }) {
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [resumeId, setResumeId] = useState("");
  const [source, setSource] = useState<"stored" | "paste">("stored");
  const [job, setJob] = useState<PickedJob | null>(null);
  const [description, setDescription] = useState("");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");

  useEffect(() => {
    api<ResumeSummary[]>("/resumes").then((list) => { setResumes(list); if (list[0]) setResumeId(String(list[0].id)); }).catch(() => {});
    // Arriving from a job's Prepare button: /nova?job=123
    const id = Number(new URLSearchParams(location.search).get("job"));
    if (id) api<{ id: number; title: string; company: { name: string } }>(`/jobs/${id}`).then((j) => setJob({ id: j.id, label: `${j.title} · ${j.company.name}` })).catch(() => {});
  }, []);

  const ready = source === "stored" ? job !== null : description.trim().split(/\s+/).length >= 20;
  function start() {
    onStart({
      resume_id: resumeId ? Number(resumeId) : null,
      ...(source === "stored" ? { job_id: job?.id } : { job_description: description, job_title: title || null, company: company || null }),
    });
  }

  return (
    <Card className="grid gap-5 p-6">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <h2 className="font-bold">Your resume</h2>
          <select aria-label="Resume" value={resumeId} onChange={(e) => setResumeId(e.target.value)} className="h-10 rounded-full border bg-card px-4 text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30">
            {resumes.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            <option value="">Profile and all my projects</option>
          </select>
          <p className="text-xs text-muted-foreground">Nova asks about the projects and experience on this resume.</p>
        </div>
        <div className="grid content-start gap-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-bold">The job</h2>
            <Tabs variant="segment" label="Job source" value={source} onChange={setSource} items={[{ key: "stored", label: "From JobWatch" }, { key: "paste", label: "Paste" }]} />
          </div>
          {source === "stored" ? <JobPicker value={job} onChange={setJob} /> : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Input aria-label="Job title" placeholder="Job title" value={title} onChange={(e) => setTitle(e.target.value)} />
                <Input aria-label="Company" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
              </div>
              <Textarea aria-label="Job description" placeholder="Paste the job description" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-32 font-sans text-[13px]" />
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" disabled={!ready || busy} onClick={start}>
          {busy ? <LoaderCircle className="animate-spin" /> : <Sparkles />}{busy ? "Nova is preparing questions…" : "Start mock interview"}
        </Button>
        {busy && <span className="text-xs text-muted-foreground">Reading the job and your resume. With a local model this takes about half a minute.</span>}
      </div>
    </Card>
  );
}

function History({ sessions, onOpen, onDelete }: { sessions: SessionSummary[]; onOpen: (id: number) => void; onDelete: (id: number) => void }) {
  if (!sessions.length) return null;
  return (
    <section className="grid gap-3">
      <h2 className="text-lg font-bold">Past interviews</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {sessions.map((s) => (
          <article key={s.id} className="flex flex-col gap-3 rounded-3xl border bg-card p-4">
            <button type="button" className="grid gap-1 text-left" onClick={() => onOpen(s.id)}>
              <span className="line-clamp-2 font-bold leading-snug hover:text-brand">{s.title}</span>
              <span className="text-xs text-muted-foreground">{new Date(s.created_at).toLocaleDateString()} · {s.answered} of {s.total} answered</span>
            </button>
            {s.clarity !== null && s.evidence !== null && (
              <div className="grid grid-cols-2 gap-3"><Meter label="Clarity" value={Math.round(s.clarity)} /><Meter label="Evidence" value={Math.round(s.evidence)} /></div>
            )}
            <div className="mt-auto flex gap-1.5">
              <Button variant="secondary" size="sm" className="flex-1" onClick={() => onOpen(s.id)}>{s.answered < s.total ? "Continue" : "Review"}</Button>
              <Button variant="ghost" size="icon-sm" aria-label={`Delete ${s.title}`} onClick={() => confirm(`Delete “${s.title}”?`) && onDelete(s.id)}><Trash2 /></Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function NovaPage(shell: Shell) {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = () => api<SessionSummary[]>("/interview/sessions").then(setSessions).catch((e) => setError(errorMessage(e)));
  useEffect(() => void refresh(), []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await action(); } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  }

  const start = (body: Record<string, unknown>) => run(async () => {
    setSession(await api<Session>("/interview/sessions", post(body)));
    if (location.search) navigate("/nova");
    void refresh();
  });
  const open = (id: number) => run(async () => setSession(await api<Session>(`/interview/sessions/${id}`)));
  const answer = (index: number, text: string) => run(async () => {
    if (!session) return;
    const { turn } = await api<{ turn: Turn }>(`/interview/sessions/${session.id}/answers`, post({ question_index: index, answer: text }));
    setSession({ ...session, turns: [...session.turns, turn] });
    void refresh();
  });
  const remove = (id: number) => run(async () => { await api(`/interview/sessions/${id}`, { method: "DELETE" }); await refresh(); });

  const scored = session?.turns.filter((t) => t.answer !== "(skipped)") ?? [];
  const avg = (key: "clarity" | "evidence") => (scored.length ? Math.round(scored.reduce((sum, t) => sum + t[key], 0) / scored.length) : 0);

  return (
    <>
      <AppHeader page="nova" {...shell} />
      <main className="mx-auto grid max-w-4xl grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-16 pt-10 sm:px-6">
        {session ? (
          <>
            <Card className="sticky top-20 z-10 flex flex-wrap items-center gap-3 bg-card/90 p-3 backdrop-blur">
              <Button variant="ghost" size="sm" onClick={() => { setSession(null); void refresh(); }}><ArrowLeft />All interviews</Button>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{session.title}</p>
                <p className="truncate text-xs text-muted-foreground">{session.context.resume_label} · questions by {session.provider === "templates" ? "templates (start Ollama for tailored ones)" : session.provider}</p>
              </div>
              {scored.length > 0 && <div className="grid w-56 grid-cols-2 gap-3"><Meter label="Clarity" value={avg("clarity")} /><Meter label="Evidence" value={avg("evidence")} /></div>}
            </Card>
            <Notice message={error} onDismiss={() => setError("")} />
            <NovaChat session={session} onAnswer={answer} busy={busy} />
          </>
        ) : (
          <>
            <header className="grid gap-2">
              <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand to-fuchsia-500 text-white shadow-lg shadow-brand/30"><Sparkles /></span>
              <h1 className="text-4xl font-extrabold sm:text-5xl">Practice with Nova</h1>
              <p className="max-w-2xl text-base text-muted-foreground">
                Nova builds a mock interview from the job and your resume, then scores each answer on clarity and on how well you back it up with your own projects.
              </p>
            </header>
            <Notice message={error} onDismiss={() => setError("")} />
            <Setup onStart={start} busy={busy} />
            <History sessions={sessions} onOpen={open} onDelete={remove} />
            {!sessions.length && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground"><MessageSquareText className="size-4" />Tip: applied jobs have a Prepare button that opens Nova with that job ready.</p>
            )}
          </>
        )}
      </main>
    </>
  );
}
