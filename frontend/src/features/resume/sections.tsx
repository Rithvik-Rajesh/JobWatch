import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { ItemList } from "@/components/ui/item-list";
import { newId, SECTION_LABELS, type Project, type ResumeContent, type SectionKey } from "@/features/resume/types";
import { cn } from "@/lib/utils";

/** Every section editor takes the whole content and a patch function, so the same editors serve the profile and a resume. */
export interface SectionProps {
  content: ResumeContent;
  set: (patch: Partial<ResumeContent>) => void;
  /** Show the editable section heading (resumes); the profile only edits the content. */
  headings?: boolean;
}

export function Include({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button type="button" aria-pressed={on} aria-label={`${on ? "Hide" : "Show"} on resume: ${label || "untitled"}`} title={on ? "Shown on the resume" : "Hidden from the resume"} onClick={() => onChange(!on)}
      className={cn("grid size-5 shrink-0 place-items-center rounded-md border transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-foreground/40")}>
      {on && <Check className="size-3.5" strokeWidth={3} />}
    </button>
  );
}

export function Bullets({ items, onChange, label = "Bullet points" }: { items: string[]; onChange: (items: string[]) => void; label?: string }) {
  return (
    <div className="grid gap-1.5">
      <span className="px-1 text-[11px] font-semibold text-muted-foreground">{label}</span>
      {items.map((text, index) => (
        <div key={index} className="flex items-start gap-1.5">
          <span className="pt-2.5 text-muted-foreground">•</span>
          <Textarea aria-label={`${label} ${index + 1}`} value={text} onChange={(e) => onChange(items.map((b, i) => (i === index ? e.target.value : b)))} className="field-sizing-content min-h-9 flex-1 bg-card font-sans text-[13px]" />
          <Button variant="ghost" size="icon-xs" className="mt-1.5" aria-label={`Remove ${label.toLowerCase()} ${index + 1}`} onClick={() => onChange(items.filter((_, i) => i !== index))}><X /></Button>
        </div>
      ))}
      <Button variant="ghost" size="xs" className="justify-self-start" onClick={() => onChange([...items, ""])}><Plus />Add bullet</Button>
    </div>
  );
}

function SectionCard({ section, content, set, headings, aside, children }: SectionProps & { section: SectionKey | "header"; aside?: React.ReactNode; children: React.ReactNode }) {
  const title = section === "header" ? "Header" : content.titles[section] || SECTION_LABELS[section];
  return (
    <Disclosure open title={title} aside={aside}>
      <div className="grid gap-3">
        {headings && section !== "header" && (
          <Field label="Section heading" value={content.titles[section]} onChange={(value) => set({ titles: { ...content.titles, [section]: value } })} className="max-w-xs" />
        )}
        {children}
      </div>
    </Disclosure>
  );
}

const shown = (items: { include: boolean }[]) => <span className="text-xs text-muted-foreground">{items.filter((i) => i.include).length} of {items.length} shown</span>;
const heading = (text: string) => <span className="truncate text-sm font-semibold">{text}</span>;

export function HeaderEditor(props: SectionProps) {
  const { content: c, set } = props;
  return (
    <SectionCard section="header" {...props}>
      <Field label="Full name" value={c.name} onChange={(name) => set({ name })} />
      <ItemList items={c.links} onChange={(links) => set({ links })} addLabel="Add contact" create={() => ({ text: "", url: "" })}
        head={(l) => heading(l.text || "Contact")}
        render={(l, update) => (
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Field label="Text shown" value={l.text} onChange={(text) => update({ text })} placeholder="github.com/you" />
            <Field label="Link (optional)" value={l.url} onChange={(url) => update({ url })} placeholder="https://github.com/you" />
          </div>
        )} />
    </SectionCard>
  );
}

export function SummaryEditor(props: SectionProps) {
  return (
    <SectionCard section="summary" {...props}>
      <Field label="About you" multiline value={props.content.summary} onChange={(summary) => props.set({ summary })} />
    </SectionCard>
  );
}

export function EducationEditor(props: SectionProps) {
  const { content: c, set } = props;
  return (
    <SectionCard section="education" {...props} aside={shown(c.education)}>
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
    </SectionCard>
  );
}

export function SkillsEditor(props: SectionProps) {
  const { content: c, set } = props;
  return (
    <SectionCard section="skills" {...props} aside={shown(c.skills)}>
      <ItemList items={c.skills} onChange={(skills) => set({ skills })} addLabel="Add skill row"
        create={() => ({ id: newId(), label: "", items: "", include: true })}
        head={(s, update) => <div className="flex items-center gap-2"><Include on={s.include} label={s.label} onChange={(include) => update({ include })} />{heading(s.label || "Skill group")}</div>}
        render={(s, update) => (
          <div className="grid gap-2.5 sm:grid-cols-[12rem_1fr]">
            <Field label="Group" value={s.label} onChange={(label) => update({ label })} />
            <Field label="Skills" multiline value={s.items} onChange={(items) => update({ items })} />
          </div>
        )} />
    </SectionCard>
  );
}

export function ExperienceEditor(props: SectionProps) {
  const { content: c, set } = props;
  return (
    <SectionCard section="experience" {...props} aside={shown(c.experience)}>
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
    </SectionCard>
  );
}

export function AwardsEditor(props: SectionProps) {
  return (
    <SectionCard section="awards" {...props}>
      <Bullets items={props.content.awards} onChange={(awards) => props.set({ awards })} />
    </SectionCard>
  );
}

/** One project as a collapsible card. `actions` adds buttons such as remove or move. */
export function ProjectCard({ project: p, onChange, open, onToggle, include, actions }: {
  project: Project;
  onChange: (patch: Partial<Project>) => void;
  open: boolean;
  onToggle: () => void;
  include?: boolean;
  actions?: React.ReactNode;
}) {
  return (
    <div className={cn("rounded-2xl border transition-colors", !include || p.include ? "border-foreground/15 bg-card" : "border-transparent bg-muted/60")}>
      <div className="flex items-center gap-3 p-3">
        {include && <Include on={p.include} label={p.name} onChange={(on) => onChange({ include: on })} />}
        <button type="button" className="min-w-0 flex-1 text-left" onClick={onToggle} aria-expanded={open}>
          <span className="block truncate font-semibold">{p.name || "Untitled project"}</span>
          <span className="block truncate text-xs text-muted-foreground">{p.tech || "No tech stack"} · {p.bullets.filter(Boolean).length} bullets</span>
        </button>
        <Button variant="ghost" size="xs" onClick={onToggle}>{open ? "Done" : "Edit"}</Button>
      </div>
      {open && (
        <div className="grid gap-2.5 border-t p-3">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Field label="Project name" value={p.name} onChange={(name) => onChange({ name })} />
            <Field label="Tech stack" value={p.tech} onChange={(tech) => onChange({ tech })} />
          </div>
          <Bullets items={p.bullets} onChange={(bullets) => onChange({ bullets })} />
          {actions && <div className="flex flex-wrap gap-1.5">{actions}</div>}
        </div>
      )}
    </div>
  );
}

/** Order and visibility of the resume's sections. */
export function LayoutEditor({ content: c, set }: SectionProps) {
  const move = (index: number, by: number) => {
    const next = [...c.sections];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    set({ sections: next });
  };
  return (
    <Disclosure open title="Layout" aside={<span className="text-xs text-muted-foreground">{c.sections.filter((s) => s.visible).length} of {c.sections.length} sections shown</span>}>
      <p className="mb-2 text-xs text-muted-foreground">The header always comes first. Move sections up or down and hide the ones this job does not need.</p>
      <ol className="grid gap-1.5">
        {c.sections.map((section, index) => (
          <li key={section.key} className={cn("flex items-center gap-2 rounded-xl bg-muted/60 py-1.5 pl-3 pr-1.5", !section.visible && "opacity-60")}>
            <span className="w-5 text-xs tabular-nums text-muted-foreground">{index + 1}</span>
            <span className={cn("flex-1 text-sm font-semibold", !section.visible && "line-through")}>{c.titles[section.key] || SECTION_LABELS[section.key]}</span>
            <Button variant="ghost" size="icon-xs" aria-label={`${section.visible ? "Hide" : "Show"} ${SECTION_LABELS[section.key]}`} title={section.visible ? "Hide section" : "Show section"}
              onClick={() => set({ sections: c.sections.map((s) => (s.key === section.key ? { ...s, visible: !s.visible } : s)) })}>
              {section.visible ? <Eye /> : <EyeOff />}
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label={`Move ${SECTION_LABELS[section.key]} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp /></Button>
            <Button variant="ghost" size="icon-xs" aria-label={`Move ${SECTION_LABELS[section.key]} down`} disabled={index === c.sections.length - 1} onClick={() => move(index, 1)}><ArrowDown /></Button>
          </li>
        ))}
      </ol>
    </Disclosure>
  );
}
