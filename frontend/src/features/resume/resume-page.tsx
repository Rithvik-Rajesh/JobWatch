import { Copy, Download, FileText, Library, LoaderCircle, Save, Trash2 } from "lucide-react";
import type { Shell } from "@/app";
import { AppHeader } from "@/components/layout/app-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { ResumeEditor } from "@/features/resume/editor";
import { useResume } from "@/features/resume/use-resume";
import { resumePdfUrl } from "@/lib/api";

export function ResumePage(shell: Shell) {
  const r = useResume();
  const included = r.content?.projects.filter((p) => p.include).length ?? 0;

  function open(value: string) {
    if (r.dirty && !confirm("You have unsaved changes. Discard them?")) return;
    r.open(value === "library" ? null : Number(value));
  }

  return (
    <>
      <AppHeader page="resume" {...shell} />
      <main className="mx-auto grid max-w-[1400px] grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-16 pt-10 sm:px-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-extrabold sm:text-5xl">Resume</h1>
            <p className="mt-2 text-base text-muted-foreground">Pick the projects and wording that fit each job, then save a named copy.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="resume-picker">Open</label>
            <select id="resume-picker" value={r.current?.id ?? "library"} onChange={(e) => open(e.target.value)}
              className="h-9 rounded-full border bg-card px-4 text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30">
              <option value="library">New from library</option>
              {r.resumes.map((resume) => <option key={resume.id} value={resume.id}>{resume.label}</option>)}
            </select>
            <Button variant="ghost" size="sm" disabled={r.busy || !r.content} onClick={r.saveLibrary} title="New resumes start from the library">
              <Library />Save as library
            </Button>
          </div>
        </header>

        <Card className="flex flex-wrap items-center gap-2 p-2 pl-4">
          <FileText className="size-4 text-muted-foreground" />
          <Input aria-label="Resume name" placeholder="Name this resume, e.g. Backend – Stripe" value={r.label} onChange={(e) => r.setLabel(e.target.value)} className="h-9 min-w-48 flex-1 bg-transparent px-1" />
          {r.dirty && <span className="text-xs font-semibold text-warning">Unsaved changes</span>}
          <Button size="sm" disabled={r.busy || !r.label.trim() || !r.content} onClick={() => r.save()}>
            {r.busy ? <LoaderCircle className="animate-spin" /> : <Save />}{r.current ? "Save" : "Save resume"}
          </Button>
          {r.current && <Button variant="outline" size="sm" disabled={r.busy || !r.label.trim()} onClick={() => r.save(true)}><Copy />Save as copy</Button>}
          <Button asChild variant="outline" size="sm" className={!r.current || r.dirty ? "pointer-events-none opacity-50" : undefined}>
            <a href={r.current ? resumePdfUrl(r.current.id) : undefined} aria-disabled={!r.current || r.dirty} title={r.dirty ? "Save first to download this version" : "Download the saved PDF"}><Download />Download</a>
          </Button>
          {r.current && <Button variant="ghost" size="icon-sm" aria-label="Delete resume" disabled={r.busy} onClick={() => confirm(`Delete “${r.current?.label}”?`) && r.remove()}><Trash2 /></Button>}
        </Card>

        <Notice message={r.error} onDismiss={r.clearError} />
        {r.notice && <p role="status" className="px-1 text-xs font-medium text-success">{r.notice}</p>}

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <section aria-label="Resume content">
            {r.content ? <ResumeEditor content={r.content} onChange={r.setContent} /> : <div className="grid gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 rounded-2xl" />)}</div>}
          </section>
          <section aria-label="Preview" className="sticky top-24 grid gap-2">
            <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
              <span>{included} project{included === 1 ? "" : "s"} included</span>
              <span className="flex items-center gap-1.5">{r.rendering && <LoaderCircle className="size-3.5 animate-spin" />}{r.rendering ? "Rendering…" : "Live preview"}</span>
            </div>
            <div className="overflow-hidden rounded-3xl border bg-white shadow-xl shadow-black/5">
              {r.preview ? <iframe title="Resume preview" src={`${r.preview}#toolbar=0&navpanes=0&view=FitH`} className="h-[calc(100dvh-9rem)] w-full" /> : <Skeleton className="h-[calc(100dvh-9rem)] rounded-none" />}
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
