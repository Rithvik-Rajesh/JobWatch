import { FolderOpen, Plus, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import { ProjectCard } from "@/features/resume/sections";
import { SaveBar } from "@/features/resume/save-bar";
import { newId, type Project } from "@/features/resume/types";
import type { Library } from "@/features/resume/use-library";

export const matchesProject = (p: Project, query: string) =>
  !query.trim() || `${p.name} ${p.tech} ${p.bullets.join(" ")}`.toLowerCase().includes(query.trim().toLowerCase());

/** The project library: every project you might put on a resume. */
export function ProjectsTab({ lib }: { lib: Library }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  if (!lib.library) return <div className="grid gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-16 rounded-2xl" />)}</div>;
  const projects = lib.library.projects;
  const set = (next: Project[]) => lib.edit({ projects: next });
  const shown = projects.filter((p) => matchesProject(p, query));

  function add() {
    const project: Project = { id: newId(), name: "", tech: "", bullets: [""], include: true };
    set([project, ...projects]);
    setOpen(project.id);
    setQuery("");
  }

  function move(index: number, by: number) {
    const next = [...projects];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    set(next);
  }

  return (
    <div className="grid max-w-3xl gap-3">
      <p className="px-1 text-sm text-muted-foreground">Keep every project here. When you build a resume, search this library and add the ones that fit the job; edits inside a resume never change these.</p>
      <Notice message={lib.error} onDismiss={lib.clearError} />
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search projects" placeholder={`Search ${projects.length} projects by name, tech or wording`} value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
        </div>
        <Button className="h-9" onClick={add}><Plus />New project</Button>
      </div>
      {shown.map((p) => {
        const index = projects.indexOf(p);
        return (
          <ProjectCard key={p.id} project={p} open={open === p.id} onToggle={() => setOpen(open === p.id ? null : p.id)}
            onChange={(patch) => set(projects.map((x) => (x.id === p.id ? { ...x, ...patch } : x)))}
            actions={
              <>
                <Button variant="outline" size="xs" disabled={index === 0} onClick={() => move(index, -1)}>Move up</Button>
                <Button variant="outline" size="xs" disabled={index === projects.length - 1} onClick={() => move(index, 1)}>Move down</Button>
                <Button variant="ghost" size="xs" className="ml-auto text-destructive" onClick={() => confirm(`Delete "${p.name || "Untitled project"}" from the library? Saved resumes keep their copy.`) && set(projects.filter((x) => x.id !== p.id))}>Delete project</Button>
              </>
            } />
        );
      })}
      {!shown.length && <Empty icon={<FolderOpen />} title={projects.length ? "No projects match" : "No projects yet"} description={projects.length ? "Try another word." : "Add your first project."} />}
      <SaveBar what="projects" dirty={lib.dirty} busy={lib.busy} notice={lib.notice} onSave={lib.save} onDiscard={lib.discard} />
    </div>
  );
}
