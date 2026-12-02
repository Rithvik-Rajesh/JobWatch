import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Disclosure } from "@/components/ui/disclosure";
import { Input, Textarea } from "@/components/ui/input";
import type { FetchRun } from "@/features/fetch/use-fetch-run";

function WordList({ label, placeholder, words, onChange }: { label: string; placeholder: string; words: string[]; onChange: (words: string[]) => void }) {
  const [draft, setDraft] = useState("");
  return (
    <div className="grid content-start gap-2">
      <strong className="text-xs">{label}</strong>
      <div className="flex flex-wrap gap-1.5">
        {words.map((word, index) => <Chip key={word} onRemove={() => onChange(words.filter((_, other) => other !== index))}>{word}</Chip>)}
      </div>
      <Input
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          const word = draft.trim().toLowerCase();
          if (word && !words.includes(word)) onChange([...words, word]);
          setDraft("");
        }}
      />
    </div>
  );
}

export function RulesEditor({ run }: { run: FetchRun }) {
  const config = run.config;
  if (!config) return null;
  return (
    <Disclosure title="Rules and model prompt">
      <div className="grid gap-4">
        <p className="text-xs text-muted-foreground">Jobs asking for 2 or more years of experience are always marked not fresher.</p>
        <div className="grid gap-4 md:grid-cols-3">
          <WordList label="Rejection words (title)" placeholder="Add a word and press Enter" words={config.rejection_words} onChange={(words) => run.editConfig({ ...config, rejection_words: words })} />
          <WordList label="Acceptance words (title)" placeholder="Add a word and press Enter" words={config.acceptance_words} onChange={(words) => run.editConfig({ ...config, acceptance_words: words })} />
          <WordList label="Acceptance phrases (description)" placeholder="Add a phrase and press Enter" words={config.description_phrases} onChange={(words) => run.editConfig({ ...config, description_phrases: words })} />
        </div>
        <label className="grid gap-2 text-xs text-muted-foreground">
          Model prompt, used only for jobs left unmarked by the rules
          <Textarea value={config.prompt} onChange={(e) => run.editConfig({ ...config, prompt: e.target.value })} />
        </label>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={run.saveConfig}>Save rules and prompt</Button>
          {run.saved && <span role="status" className="text-xs text-success">Saved</span>}
        </div>
      </div>
    </Disclosure>
  );
}
