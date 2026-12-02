import { Check, Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { ItemList } from "@/components/ui/item-list";
import { newId, type Project, type ResumeContent, type SectionTitles } from "@/features/resume/types";
import { cn } from "@/lib/utils";

type Set = (patch: Partial<ResumeContent>) => void;

function Include({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={`${on ? "Remove from" : "Add to"} resume: ${label || "untitled"}`} onClick={() => onChange(!on)}
      className={cn("grid size-5 shrink-0 place-items-center rounded-md border transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-foreground/40")}>
      {on && <Check className="size-3.5" strokeWidth={3} />}
    </button>
  );
}

function Bullets({ items, onChange }: { items: string[]; onChange: (items: string[]) => void }) {
  return (
    <div className="grid gap-1.5">
      <span className="px-1 text-[11px] font-semibold text-muted-foreground">Bullet points</span>
      {items.map((text, index) => (
        <div key={index} className="flex items-start gap-1.5">
          <span className="pt-2.5 text-muted-foreground">•</span>
          <Textarea aria-label={`Bullet ${index + 1}`} value={text} onChange={(e) => onChange(items.map((b, i) => (i === index ? e.target.value : b)))} className="field-sizing-content min-h-9 flex-1 bg-card font-sans text-[13px]" />
          <Button variant="ghost" size="icon-xs" className="mt-1.5" aria-label={`Remove bullet ${index + 1}`} onClick={() => onChange(items.filter((_, i) => i !== index))}><X /></Button>
        </div>
      ))}
      <Button variant="ghost" size="xs" className="justify-self-start" onClick={() => onChange([...items, ""])}><Plus />Add bullet</Button>
    </div>
  );
}

function Section({ title, titleKey, titles, set, aside, children }: { title: string; titleKey?: keyof SectionTitles; titles: SectionTitles; set: Set; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Disclosure open title={titleKey ? titles[titleKey] || title : title} aside={aside}>
      <div className="grid gap-3">
        {titleKey && <Field label="Section heading" value={titles[titleKey]} onChange={(value) => set({ titles: { ...titles, [titleKey]: value } })} className="max-w-xs" />}
        {children}
      </div>
    </Disclosure>
  );
}

const count = (items: { include: boolean }[]) => <span className="text-xs text-muted-foreground">{items.filter((i) => i.include).length} of {items.length} shown</span>;

function Projects({ c, set }: { c: ResumeContent; set: Set }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const needle = query.trim().toLowerCase();
  const update = (id: string, patch: Partial<Project>) => set({ projects: c.projects.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  const shown = c.projects.filter((p) => !needle || `${p.name} ${p.tech} ${p.bullets.join(" ")}`.toLowerCase().includes(needle));

  function add() {
    const project: Project = { id: newId(), name: "", tech: "", bullets: [""], include: true };
    set({ projects: [project, ...c.projects] });
    setOpen(project.id);
    setQuery("");
  }

  return (
    <Section title="Projects" titleKey="projects" titles={c.titles} set={set} aside={count(c.projects)}>
      <p className="text-xs text-muted-foreground">Your project library. Tick the ones that fit the job; only ticked projects are printed, in this order.</p>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search projects" placeholder="Search projects or skills" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
        </div>
        <Button size="sm" className="h-9" onClick={add}><Plus />New project</Button>
      </div>
      {shown.map((p) => {
        const index = c.projects.indexOf(p);
        const editing = open === p.id;
        return (
          <div key={p.id} className={cn("rounded-2xl border transition-colors", p.include ? "border-foreground/20 bg-card" : "border-transparent bg-muted/60")}>
            <div className="flex items-center gap-3 p-3">
              <Include on={p.include} label={p.name} onChange={(include) => update(p.id, { include })} />
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpen(editing ? null : p.id)} aria-expanded={editing}>
                <span className="block truncate font-semibold">{p.name || "Untitled project"}</span>
                <span className="block truncate text-xs text-muted-foreground">{p.tech || "No tech stack"} · {p.bullets.filter(Boolean).length} bullets</span>
              </button>
              <Button variant="ghost" size="xs" onClick={() => setOpen(editing ? null : p.id)}>{editing ? "Done" : "Edit"}</Button>
            </div>
            {editing && (
              <div className="grid gap-2.5 border-t p-3">
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <Field label="Project name" value={p.name} onChange={(name) => update(p.id, { name })} />
                  <Field label="Tech stack" value={p.tech} onChange={(tech) => update(p.id, { tech })} />
                </div>
                <Bullets items={p.bullets} onChange={(bullets) => update(p.id, { bullets })} />
                <div className="flex gap-1.5">
                  <Button variant="outline" size="xs" disabled={index === 0} onClick={() => { const next = [...c.projects]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; set({ projects: next }); }}>Move up</Button>
                  <Button variant="outline" size="xs" disabled={index === c.projects.length - 1} onClick={() => { const next = [...c.projects]; [next[index + 1], next[index]] = [next[index], next[index + 1]]; set({ projects: next }); }}>Move down</Button>
                  <Button variant="ghost" size="xs" className="ml-auto text-destructive" onClick={() => confirm(`Delete "${p.name || "Untitled project"}" from the library?`) && set({ projects: c.projects.filter((x) => x.id !== p.id) })}>Delete project</Button>
                </div>
              </div>
            )}
          </div>
        );
      })}
      {!shown.length && <p className="py-4 text-center text-xs text-muted-foreground">{c.projects.length ? "No projects match." : "No projects yet. Add your first one."}</p>}
    </Section>
  );
}

export function ResumeEditor({ content: c, onChange }: { content: ResumeContent; onChange: (next: ResumeContent) => void }) {
  const set: Set = (patch) => onChange({ ...c, ...patch });
  const heading = (text: string) => <span className="truncate text-sm font-semibold">{text}</span>;
  return (
    <div className="grid gap-3">
      <p className="px-1 text-xs text-muted-foreground">Wrap words in <code className="rounded bg-muted px-1">**double asterisks**</code> to make them bold. Empty fields are left out.</p>
      <Section title="Header" titles={c.titles} set={set}>
        <Field label="Full name" value={c.name} onChange={(name) => set({ name })} />
        <ItemList items={c.links} onChange={(links) => set({ links })} addLabel="Add contact" create={() => ({ text: "", url: "" })}
          head={(l) => heading(l.text || "Contact")}
          render={(l, update) => (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Text shown" value={l.text} onChange={(text) => update({ text })} placeholder="github.com/you" />
              <Field label="Link (optional)" value={l.url} onChange={(url) => update({ url })} placeholder="https://github.com/you" />
            </div>
          )} />
      </Section>
      <Section title="Summary" titleKey="summary" titles={c.titles} set={set}>
        <Field label="About you" multiline value={c.summary} onChange={(summary) => set({ summary })} />
      </Section>
      <Section title="Education" titleKey="education" titles={c.titles} set={set} aside={count(c.education)}>
        <ItemList items={c.education} onChange={(education) => set({ education })} addLabel="Add education"
          create={() => ({ id: newId(), school: "", location: "", degree: "", dates: "", include: true })}
          head={(e, update) => <div className="flex items-center gap-2"><Include on={e.include} label={e.school} onChange={(include) => update({ include })} />{heading(e.school || "School")}</div>}
          render={(e, update) => (
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="School" value={e.school} onChange={(school) => update({ school })} />
              <Field label="Location" value={e.location} onChange={(location) => update({ location })} />
              <Field label="Degree and grade" value={e.degree} onChange={(degree) => update({ degree })} />
              <Field label="Dates" value={e.dates} onChange={(dates) => update({ dates })} />
            </div>
          )} />
      </Section>
      <Section title="Skills" titleKey="skills" titles={c.titles} set={set} aside={count(c.skills)}>
        <ItemList items={c.skills} onChange={(skills) => set({ skills })} addLabel="Add skill row"
          create={() => ({ id: newId(), label: "", items: "", include: true })}
          head={(s, update) => <div className="flex items-center gap-2"><Include on={s.include} label={s.label} onChange={(include) => update({ include })} />{heading(s.label || "Skill group")}</div>}
          render={(s, update) => (
            <div className="grid gap-2.5 sm:grid-cols-[12rem_1fr]">
              <Field label="Group" value={s.label} onChange={(label) => update({ label })} />
              <Field label="Skills" multiline value={s.items} onChange={(items) => update({ items })} />
            </div>
          )} />
      </Section>
      <Section title="Experience" titleKey="experience" titles={c.titles} set={set} aside={count(c.experience)}>
        <ItemList items={c.experience} onChange={(experience) => set({ experience })} addLabel="Add experience"
          create={() => ({ id: newId(), role: "", dates: "", organization: "", location: "", bullets: [""], include: true })}
          head={(e, update) => <div className="flex items-center gap-2"><Include on={e.include} label={e.role} onChange={(include) => update({ include })} />{heading([e.role, e.organization].filter(Boolean).join(" · ") || "Role")}</div>}
          render={(e, update) => (
            <>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <Field label="Role" value={e.role} onChange={(role) => update({ role })} />
                <Field label="Dates" value={e.dates} onChange={(dates) => update({ dates })} />
                <Field label="Organization" value={e.organization} onChange={(organization) => update({ organization })} />
                <Field label="Location" value={e.location} onChange={(location) => update({ location })} />
              </div>
              <Bullets items={e.bullets} onChange={(bullets) => update({ bullets })} />
            </>
          )} />
      </Section>
      <Projects c={c} set={set} />
      <Section title="Leadership & Awards" titleKey="awards" titles={c.titles} set={set}>
        <Bullets items={c.awards} onChange={(awards) => set({ awards })} />
      </Section>
    </div>
  );
}
