import { ArrowLeft, Copy, Download, FileText, LoaderCircle, Plus, RotateCcw, Save, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { matchesProject } from "@/features/resume/projects-tab";
import {
  AwardsEditor, EducationEditor, ExperienceEditor, HeaderEditor, LayoutEditor, ProjectCard, SkillsEditor, SummaryEditor, type SectionProps,
} from "@/features/resume/sections";
import { newId, type Project, type ResumeContent, type SectionKey } from "@/features/resume/types";
import type { Drafts } from "@/features/resume/use-draft";
import { resumePdfUrl } from "@/lib/api";

/** The resume's own projects (copies, so edits stay in this resume) and a search over the library to add more. */
function ResumeProjects({ content: c, set, library }: SectionProps & { library: Project[] }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const added = new Set(c.projects.map((p) => p.source_id));
  const candidates = library.filter((p) => !added.has(p.id) && matchesProject(p, query));
  const update = (id: string, patch: Partial<Project>) => set({ projects: c.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  const move = (index: number, by: number) => {
    const next = [...c.projects];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    set({ projects: next });
  };

  return (
    <Disclosure open title={c.titles.projects || "Projects"} aside={<span className="text-xs text-muted-foreground">{c.projects.filter((p) => p.include).length} on this resume</span>}>
      <div className="grid gap-3">
        <Field label="Section heading" value={c.titles.projects} onChange={(value) => set({ titles: { ...c.titles, projects: value } })} className="max-w-xs" />
        {c.projects.map((p, index) => {
          const source = library.find((x) => x.id === p.source_id);
          return (
            <ProjectCard key={p.id} project={p} include open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)} onChange={(patch) => update(p.id, patch)}
              actions={
                <>
                  <Button variant="outline" size="xs" disabled={index === 0} onClick={() => move(index, -1)}>Move up</Button>
                  <Button variant="outline" size="xs" disabled={index === c.projects.length - 1} onClick={() => move(index, 1)}>Move down</Button>
                  {source && <Button variant="outline" size="xs" title="Replace this copy with the library's current wording" onClick={() => update(p.id, { name: source.name, tech: source.tech, bullets: [...source.bullets] })}><RotateCcw />Library wording</Button>}
                  <Button variant="ghost" size="xs" className="ml-auto text-destructive" onClick={() => set({ projects: c.projects.filter((x) => x.id !== p.id) })}>Remove from resume</Button>
                </>
              } />
          );
        })}
        {!c.projects.length && <p className="rounded-2xl bg-muted/60 p-4 text-center text-sm text-muted-foreground">No projects yet. Search your library below and add the ones that fit this job.</p>}

        <div className="grid gap-2 rounded-2xl border border-dashed p-3">
          <span className="text-xs font-semibold text-muted-foreground">Add from your library</span>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input aria-label="Search the project library" placeholder="Search by name, tech or wording, e.g. Redis" value={query} onChange={(e) => setQuery(e.target.value)} className="bg-card pl-9" />
          </div>
          <ul className="grid max-h-80 gap-1 overflow-auto">
            {candidates.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-muted">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{p.name || "Untitled project"}</span>
                  <span className="block truncate text-xs text-muted-foreground">{p.tech}</span>
                </span>
                <Button size="xs" onClick={() => set({ projects: [...c.projects, { ...p, bullets: [...p.bullets], id: newId(), source_id: p.id, include: true }] })}><Plus />Add</Button>
              </li>
            ))}
            {!candidates.length && <li className="px-2 py-1.5 text-xs text-muted-foreground">{library.length ? (query ? "No library projects match." : "Every library project is already on this resume.") : "Your library is empty. Add projects in the Projects tab."}</li>}
          </ul>
        </div>
      </div>
    </Disclosure>
  );
}

const EDITORS: Record<Exclude<SectionKey, "projects">, (props: SectionProps) => React.ReactNode> = {
  summary: SummaryEditor, education: EducationEditor, skills: SkillsEditor, experience: ExperienceEditor, awards: AwardsEditor,
};

export function ResumeEditor({ drafts, library, onBack }: { drafts: Drafts; library: ResumeContent | null; onBack: () => void }) {
  const draft = drafts.draft!;
  const c = draft.content;
  const props: SectionProps = { content: c, set: drafts.edit, headings: true };
  const included = c.projects.filter((p) => p.include).length;
  const current = draft.current;

  return (
    <div className="grid gap-4">
      <Card className="flex flex-wrap items-center gap-2 p-2 pl-2">
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft />All resumes</Button>
        <FileText className="ml-1 size-4 text-muted-foreground" />
        <Input aria-label="Resume name" placeholder="Name this resume, e.g. Backend – Stripe" value={draft.label} onChange={(e) => drafts.rename(e.target.value)} className="h-9 min-w-48 flex-1 bg-transparent px-1" autoFocus={!current} />
        {drafts.dirty && <span className="text-xs font-semibold text-warning">{current ? "Unsaved changes" : "Not saved yet"}</span>}
        <Button size="sm" disabled={drafts.busy || !draft.label.trim()} onClick={() => drafts.save()}>
          {drafts.busy ? <LoaderCircle className="animate-spin" /> : <Save />}Save
        </Button>
        {current && <Button variant="outline" size="sm" disabled={drafts.busy || !draft.label.trim()} onClick={() => drafts.save(true)}><Copy />Save as copy</Button>}
        <Button asChild variant="outline" size="sm" className={!current || drafts.dirty ? "pointer-events-none opacity-50" : undefined}>
          <a href={current ? resumePdfUrl(current.id) : undefined} aria-disabled={!current || drafts.dirty} title={drafts.dirty ? "Save first to download this version" : "Download the saved PDF"}><Download />Download</a>
        </Button>
        {current && <Button variant="ghost" size="icon-sm" aria-label="Delete resume" disabled={drafts.busy} onClick={() => confirm(`Delete “${current.label}”?`) && drafts.remove(current.id)}><Trash2 /></Button>}
      </Card>
      <Notice message={drafts.error} onDismiss={drafts.clearError} />
      {drafts.notice && <p role="status" className="px-1 text-xs font-medium text-success">{drafts.notice}</p>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-label="Resume content" className="grid gap-3">
          <p className="px-1 text-xs text-muted-foreground">Edits here change only this resume, never your profile or project library.</p>
          <LayoutEditor {...props} />
          <HeaderEditor {...props} />
          {c.sections.map(({ key, visible }) => (
            <div key={key} className={visible ? undefined : "opacity-60"}>
              {key === "projects" ? <ResumeProjects {...props} library={library?.projects ?? []} /> : EDITORS[key](props)}
            </div>
          ))}
        </section>
        <section aria-label="Preview" className="sticky top-24 grid gap-2">
          <div className="flex items-center justify-between px-1 text-xs text-muted-foreground">
            <span>{included} project{included === 1 ? "" : "s"} included</span>
            <span className="flex items-center gap-1.5">{drafts.rendering && <LoaderCircle className="size-3.5 animate-spin" />}{drafts.rendering ? "Rendering…" : "Live preview"}</span>
          </div>
          <div className="overflow-hidden rounded-3xl border bg-white shadow-xl shadow-black/5">
            {drafts.preview ? <iframe title="Resume preview" src={`${drafts.preview}#toolbar=0&navpanes=0&view=FitH`} className="h-[calc(100dvh-9rem)] w-full" /> : <Skeleton className="h-[calc(100dvh-9rem)] rounded-none" />}
          </div>
        </section>
      </div>
    </div>
  );
}
