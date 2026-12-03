import { BookmarkPlus, Pencil, Plus, Trash2, Zap } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { Prompt } from "@/features/nova/types";

const byTag = (prompts: Prompt[]) => [...new Set(prompts.map((p) => p.tag))].sort();

/** Search saved prompts by title, tag or text and pick one. */
export function PromptPicker({ prompts, onPick, onManage }: { prompts: Prompt[]; onPick: (p: Prompt) => void; onManage: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" aria-label="Saved prompts"><Zap />Prompts</Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 rounded-2xl p-0" align="start" side="top">
        <Command>
          <CommandInput placeholder="Search prompts or tags" />
          <CommandList>
            <CommandEmpty>No prompts match.</CommandEmpty>
            {byTag(prompts).map((tag) => (
              <CommandGroup key={tag} heading={tag}>
                {prompts.filter((p) => p.tag === tag).map((p) => (
                  <CommandItem key={p.id} value={`${p.title} ${p.tag} ${p.body}`} onSelect={() => { onPick(p); setOpen(false); }}>
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{p.title}</span>
                      <span className="block truncate text-xs text-muted-foreground">{p.body === "/interview" ? "Starts a mock interview" : p.body}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
          <button type="button" onClick={() => { setOpen(false); onManage(); }} className="flex w-full items-center gap-2 border-t px-3 py-2.5 text-left text-sm font-semibold text-brand hover:bg-muted">
            <BookmarkPlus className="size-4" />Manage prompts
          </button>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const blank = { title: "", tag: "", body: "" };

/** Create, edit and delete prompts. Tags group them in the picker. */
export function PromptsDialog({ open, onClose, prompts, onSave, onDelete, draft }: {
  open: boolean;
  onClose: () => void;
  prompts: Prompt[];
  onSave: (p: Omit<Prompt, "id"> & { id?: number }) => Promise<unknown>;
  onDelete: (id: number) => void;
  draft?: string;
}) {
  const [editing, setEditing] = useState<(Omit<Prompt, "id"> & { id?: number }) | null>(null);
  const tags = byTag(prompts);
  const form = editing ?? (draft ? { ...blank, body: draft } : null);

  async function save() {
    if (!form) return;
    await onSave(form);
    setEditing(null);
  }

  return (
    <Dialog open={open} onClose={() => { setEditing(null); onClose(); }} title="Saved prompts" className="max-w-2xl"
      description="Reusable messages for Nova, grouped by tag. {role} and {company} are filled in from the chat's job.">
      <div className="grid gap-4">
        {form ? (
          <div className="grid gap-3 rounded-2xl bg-muted/60 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Title" value={form.title} onChange={(title) => setEditing({ ...form, title })} placeholder="Salary negotiation" />
              <div className="grid gap-1">
                <span className="px-1 text-[11px] font-semibold text-muted-foreground">Tag</span>
                <Combobox label="Tag" value={form.tag || null} onChange={(tag) => setEditing({ ...form, tag: tag ?? "" })}
                  options={[...new Set([...tags, ...(form.tag ? [form.tag] : [])])].map((t) => ({ value: t, label: t }))}
                  placeholder="Pick or type a tag" searchPlaceholder="Search tags" empty="Type a new tag below." />
                <input aria-label="New tag" placeholder="…or type a new tag" value={tags.includes(form.tag) ? "" : form.tag} onChange={(e) => setEditing({ ...form, tag: e.target.value })}
                  className="h-8 rounded-full bg-card px-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/30" />
              </div>
            </div>
            <Field label="Prompt" multiline value={form.body} onChange={(body) => setEditing({ ...form, body })} placeholder="How should I negotiate an offer from {company} for {role}?" />
            <div className="flex gap-2">
              <Button size="sm" disabled={!form.title.trim() || !form.tag.trim() || !form.body.trim()} onClick={save}>Save prompt</Button>
              <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" className="justify-self-start" onClick={() => setEditing({ ...blank })}><Plus />New prompt</Button>
        )}
        {tags.map((tag) => (
          <section key={tag} className="grid gap-1.5">
            <Badge tone="info" className="justify-self-start">{tag}</Badge>
            {prompts.filter((p) => p.tag === tag).map((p) => (
              <div key={p.id} className="flex items-start gap-2 rounded-xl px-2 py-2 hover:bg-muted/60">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{p.title}</span>
                  <span className="line-clamp-2 text-xs text-muted-foreground">{p.body}</span>
                </span>
                <Button variant="ghost" size="icon-xs" aria-label={`Edit ${p.title}`} onClick={() => setEditing({ ...p })}><Pencil /></Button>
                <Button variant="ghost" size="icon-xs" aria-label={`Delete ${p.title}`} onClick={() => confirm(`Delete “${p.title}”?`) && onDelete(p.id)}><Trash2 /></Button>
              </div>
            ))}
          </section>
        ))}
      </div>
    </Dialog>
  );
}
