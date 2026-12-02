import { Download, FileText, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Drafts } from "@/features/resume/use-draft";
import { resumePdfUrl } from "@/lib/api";

const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** Every saved resume, plus the button that starts a new one from your profile. */
export function ResumesTab({ drafts, onNew, ready }: { drafts: Drafts; onNew: () => void; ready: boolean }) {
  const resumes = drafts.resumes;
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <button type="button" onClick={onNew} disabled={!ready}
        className="grid min-h-44 place-items-center content-center gap-2 rounded-3xl border-2 border-dashed p-6 text-center transition-colors hover:border-foreground/40 hover:bg-muted/50 disabled:opacity-50">
        <span className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground"><Plus /></span>
        <span className="text-base font-bold">New resume</span>
        <span className="text-xs text-muted-foreground">Starts from your profile. You pick the projects.</span>
      </button>
      {resumes === null && [0, 1].map((i) => <Skeleton key={i} className="min-h-44 rounded-3xl" />)}
      {resumes?.map((r) => (
        <article key={r.id} className="group flex min-h-44 flex-col rounded-3xl border bg-card p-5 transition-shadow hover:shadow-xl hover:shadow-black/10">
          <button type="button" className="flex flex-1 flex-col items-start gap-3 text-left" onClick={() => drafts.open(r.id)}>
            <span className="grid size-10 place-items-center rounded-xl bg-soft text-brand"><FileText className="size-5" /></span>
            <span className="line-clamp-2 text-lg font-bold leading-snug tracking-tight group-hover:text-brand">{r.label}</span>
            <span className="text-xs text-muted-foreground">Updated {when(r.updated_at ?? r.created_at)}</span>
          </button>
          <div className="mt-4 flex gap-1.5">
            <Button variant="secondary" size="sm" className="flex-1" onClick={() => drafts.open(r.id)}>Open</Button>
            {r.has_pdf && <Button asChild variant="outline" size="icon-sm"><a href={resumePdfUrl(r.id)} aria-label={`Download ${r.label}`} title="Download PDF"><Download /></a></Button>}
            <Button variant="ghost" size="icon-sm" aria-label={`Delete ${r.label}`} title="Delete" onClick={() => confirm(`Delete “${r.label}”?`) && drafts.remove(r.id)}><Trash2 /></Button>
          </div>
        </article>
      ))}
    </div>
  );
}
