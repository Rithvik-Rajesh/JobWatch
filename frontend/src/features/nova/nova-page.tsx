import { ArrowUp, Gauge, MessageSquarePlus, PanelLeft, Pencil, Search, Settings2, Sparkles, Square, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Shell } from "@/app";
import type { PickedJob } from "@/components/job-picker";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { ContextForm } from "@/features/nova/context-form";
import { Messages } from "@/features/nova/messages";
import { PromptPicker, PromptsDialog } from "@/features/nova/prompts";
import type { ChatSummary, Prompt } from "@/features/nova/types";
import { fillPrompt, useNova } from "@/features/nova/use-nova";
import { api } from "@/lib/api";
import { navigate } from "@/lib/router";
import { cn } from "@/lib/utils";

const ago = (iso: string) => {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
};

function Sidebar({ chats, active, onOpen, onNew, onDelete }: { chats: ChatSummary[] | null; active: number | null; onOpen: (id: number) => void; onNew: () => void; onDelete: (id: number) => void }) {
  const [query, setQuery] = useState("");
  const shown = (chats ?? []).filter((c) => `${c.title} ${c.preview}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <aside className="flex min-h-0 flex-col gap-3 border-r p-3">
      <Button onClick={onNew} className="justify-start"><MessageSquarePlus />New chat</Button>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Search chats" placeholder="Search chats" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
      </div>
      <nav aria-label="Chat history" className="-mx-1 grid min-h-0 content-start gap-0.5 overflow-y-auto px-1">
        {shown.map((c) => (
          <div key={c.id} className={cn("group flex items-center gap-1 rounded-xl", c.id === active ? "bg-muted" : "hover:bg-muted/60")}>
            <button type="button" onClick={() => onOpen(c.id)} aria-current={c.id === active ? "page" : undefined} className="min-w-0 flex-1 px-3 py-2 text-left">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-sm font-semibold">{c.title}</span>
                {c.interviewing && <Gauge className="size-3.5 shrink-0 text-brand" aria-label="Interview in progress" />}
                <span className="ml-auto shrink-0 text-[11px] text-muted-foreground">{ago(c.updated_at)}</span>
              </span>
              <span className="block truncate text-xs text-muted-foreground">{c.preview}</span>
            </button>
            <Button variant="ghost" size="icon-xs" className="mr-1 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" aria-label={`Delete ${c.title}`} onClick={() => confirm(`Delete “${c.title}”?`) && onDelete(c.id)}><Trash2 /></Button>
          </div>
        ))}
        {chats && !shown.length && <p className="px-3 py-4 text-center text-xs text-muted-foreground">{chats.length ? "No chats match." : "No chats yet."}</p>}
      </nav>
    </aside>
  );
}

function Title({ title, onRename }: { title: string; onRename: (t: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  useEffect(() => setValue(title), [title]);
  if (editing)
    return (
      <form className="min-w-0 flex-1" onSubmit={(e) => { e.preventDefault(); onRename(value); setEditing(false); }}>
        <Input autoFocus aria-label="Chat title" value={value} onChange={(e) => setValue(e.target.value)} onBlur={() => { onRename(value); setEditing(false); }} className="h-8" />
      </form>
    );
  return (
    <button type="button" onClick={() => setEditing(true)} className="group flex min-w-0 items-center gap-1.5 text-left" title="Rename">
      <span className="truncate font-bold">{title}</span><Pencil className="size-3.5 shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100" />
    </button>
  );
}

export function NovaPage(shell: Shell) {
  const nova = useNova();
  const { chat } = nova;
  const [draft, setDraft] = useState("");
  const [starting, setStarting] = useState<PickedJob | null | false>(false); // false = dialog closed
  const [editingContext, setEditingContext] = useState(false);
  const [managing, setManaging] = useState(false);
  const [sidebar, setSidebar] = useState(true);

  // Arriving from a job's "Prepare with Nova" button: /nova?job=123
  useEffect(() => {
    const id = Number(new URLSearchParams(location.search).get("job"));
    if (!id) return;
    navigate("/nova");
    api<{ id: number; title: string; company: { name: string } }>(`/jobs/${id}`).then((j) => setStarting({ id: j.id, label: `${j.title} · ${j.company.name}` })).catch(() => setStarting(null));
  }, []);

  async function send(text = draft) {
    const content = text.trim();
    if (!content || nova.busy) return;
    setDraft("");
    await nova.sendMessage(content);
  }

  function pick(p: Prompt) {
    if (p.body.trim() === "/interview") return void nova.startInterview();
    setDraft(fillPrompt(p.body, chat));
  }

  const waiting = nova.busy === "sending" ? "Nova is thinking…" : nova.busy === "interview" ? "Preparing interview questions from the job and your resume…" : "";

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader page="nova" {...shell} />
      <div className={cn("mx-auto grid min-h-0 w-full max-w-[1400px] flex-1 pt-3", sidebar ? "md:grid-cols-[18rem_minmax(0,1fr)]" : "grid-cols-[minmax(0,1fr)]")}>
        {sidebar && <div className="hidden min-h-0 md:flex md:flex-col"><Sidebar chats={nova.chats} active={chat?.id ?? null} onOpen={(id) => void nova.open(id)} onNew={() => setStarting(null)} onDelete={(id) => void nova.remove(id)} /></div>}
        <section className="flex min-h-0 flex-col">
          {chat ? (
            <>
              <header className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
                <Button variant="ghost" size="icon-sm" className="hidden md:inline-flex" aria-label="Toggle chat history" onClick={() => setSidebar(!sidebar)}><PanelLeft /></Button>
                <div className="min-w-0 flex-1">
                  <Title title={chat.title} onRename={(t) => t.trim() && t !== chat.title && void nova.rename(t)} />
                  <button type="button" onClick={() => setEditingContext(true)} className="flex max-w-full items-center gap-1 truncate text-xs text-muted-foreground hover:text-foreground">
                    <Settings2 className="size-3 shrink-0" />{chat.context.resume_label} · {chat.context.job_title ? [chat.context.job_title, chat.context.company].filter(Boolean).join(" at ") : "no job yet"}
                  </button>
                </div>
                {chat.interview ? (
                  <>
                    <span className="text-xs font-semibold text-brand">Interview · question {chat.interview.index + 1} of {chat.interview.total}</span>
                    <Button variant="outline" size="sm" disabled={!!nova.busy} onClick={() => void nova.stopInterview()}><Square />Stop</Button>
                  </>
                ) : (
                  <Button variant="outline" size="sm" disabled={!!nova.busy || !chat.context.job_description} title={chat.context.job_description ? "Nova asks questions one at a time and scores your answers" : "Add a job description first"} onClick={() => void nova.startInterview()}>
                    <Gauge />Mock interview
                  </Button>
                )}
              </header>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6">
                <div className="mx-auto max-w-3xl"><Messages messages={chat.messages} waiting={waiting} /></div>
              </div>
              <div className="px-4 pb-4">
                <div className="mx-auto grid max-w-3xl gap-2">
                  <Notice message={nova.error} onDismiss={nova.clearError} />
                  <div className="rounded-[26px] border bg-card p-2 shadow-xl shadow-black/5 focus-within:border-ring">
                    <Textarea aria-label="Message Nova" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={nova.busy === "interview"}
                      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }}
                      placeholder={chat.interview ? "Answer the question as you would out loud… (Shift+Enter for a new line)" : "Ask Nova anything about this job or your resume… (/interview, /stop)"}
                      className="field-sizing-content max-h-56 min-h-11 border-0 bg-transparent px-3 font-sans text-[15px] focus-visible:ring-0" />
                    <div className="flex items-center gap-1">
                      <PromptPicker prompts={nova.prompts} onPick={pick} onManage={() => setManaging(true)} />
                      {draft.trim() && <Button variant="ghost" size="sm" onClick={() => setManaging(true)} title="Save this message as a prompt">Save as prompt</Button>}
                      <Button size="icon-sm" className="ml-auto" aria-label="Send" disabled={!draft.trim() || !!nova.busy} onClick={() => void send()}><ArrowUp /></Button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto p-6">
              <div className="grid max-w-xl justify-items-center gap-4 text-center">
                <span className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-brand to-fuchsia-500 text-white shadow-lg shadow-brand/30"><Sparkles className="size-6" /></span>
                <h1 className="text-4xl font-extrabold sm:text-5xl">Nova</h1>
                <p className="text-base text-muted-foreground">Your interview and application coach. Pick a resume and a job, then ask anything, use a saved prompt, or run a mock interview that scores your answers.</p>
                <Button size="lg" onClick={() => setStarting(null)}><MessageSquarePlus />New chat</Button>
                {nova.chats && nova.chats.length > 0 && <p className="text-sm text-muted-foreground md:hidden">Your past chats: {nova.chats.slice(0, 3).map((c) => c.title).join(", ")}</p>}
                <Notice message={nova.error} onDismiss={nova.clearError} />
              </div>
            </div>
          )}
        </section>
      </div>

      <Dialog open={starting !== false} onClose={() => setStarting(false)} title="New chat" className="max-w-xl" description="What should Nova know about?">
        <ContextForm key={starting ? starting.id : "new"} initialJob={starting || null} submitLabel={nova.busy === "creating" ? "Starting…" : "Start chat"} busy={nova.busy === "creating"}
          onSubmit={async (context) => { if (await nova.create(context)) setStarting(false); }} />
      </Dialog>
      <Dialog open={editingContext} onClose={() => setEditingContext(false)} title="Change resume or job" className="max-w-xl" description="Nova uses these for every reply in this chat.">
        <ContextForm submitLabel="Update chat" busy={nova.busy === "creating"} onSubmit={async (context) => { await nova.updateContext(context); setEditingContext(false); }} />
      </Dialog>
      <PromptsDialog open={managing} onClose={() => setManaging(false)} prompts={nova.prompts} draft={draft.trim()} onSave={nova.savePrompt} onDelete={(id) => void nova.deletePrompt(id)} />
    </div>
  );
}
