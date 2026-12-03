import { AlertTriangle, LoaderCircle, Sparkles } from "lucide-react";
import { useEffect, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Markdown } from "@/features/nova/markdown";
import type { Message, Scores } from "@/features/nova/types";
import { cn } from "@/lib/utils";

const KIND: Record<string, string> = { project: "Your project", technical: "Technical", behavioral: "Behavioral", role: "Role fit" };

export function Meter({ label, value }: { label: string; value: number }) {
  const tone = value >= 4 ? "bg-success" : value >= 3 ? "bg-warning" : "bg-destructive";
  return (
    <div className="grid gap-1">
      <div className="flex justify-between text-xs"><span className="font-semibold">{label}</span><span className="tabular-nums text-muted-foreground">{value}/5</span></div>
      <div className="flex gap-1" role="img" aria-label={`${label} ${value} out of 5`}>
        {[1, 2, 3, 4, 5].map((n) => <span key={n} className={cn("h-1.5 flex-1 rounded-full", n <= Math.round(value) ? tone : "bg-card")} />)}
      </div>
    </div>
  );
}

function Avatar() {
  return <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-fuchsia-500 text-white"><Sparkles className="size-4" /></span>;
}

function Feedback({ scores }: { scores: Scores }) {
  const refs = [...scores.references.projects, ...scores.references.skills, ...scores.references.numbers];
  return (
    <div className="grid gap-3">
      <div className="grid grid-cols-2 gap-4"><Meter label="Clarity" value={scores.clarity} /><Meter label="Project evidence" value={scores.evidence} /></div>
      <Markdown text={scores.feedback} />
      {refs.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5"><span className="text-xs font-semibold text-muted-foreground">You used</span>{refs.map((r) => <Badge key={r} tone="success">{r}</Badge>)}</div>
      ) : <p className="text-xs text-muted-foreground">No project, skill or number from your resume was mentioned.</p>}
      {scores.stronger_answer && (
        <details className="rounded-2xl bg-card p-3"><summary className="text-xs font-semibold text-brand">A stronger opening</summary><p className="mt-2">{scores.stronger_answer}</p></details>
      )}
      {scores.follow_up && <p className="italic text-muted-foreground">They might follow up: “{scores.follow_up}”</p>}
      <span className="text-[11px] text-muted-foreground">Scored by {scores.scored_by}</span>
    </div>
  );
}

function Bubble({ m }: { m: Message }) {
  if (m.role === "user")
    return (
      <div className="flex justify-end">
        <div className={cn("max-w-[80%] whitespace-pre-wrap rounded-3xl rounded-tr-md bg-primary px-4 py-2.5 text-primary-foreground", m.pending && "opacity-70")}>
          {m.kind === "answer" && <span className="mb-1 block text-[11px] font-semibold opacity-70">Answer to question {(m.question_index ?? 0) + 1}</span>}
          {m.content}
        </div>
      </div>
    );
  return (
    <div className="flex items-start gap-3">
      <Avatar />
      <div className={cn("min-w-0 max-w-[85%] rounded-3xl rounded-tl-md px-4 py-3", m.kind === "error" ? "bg-destructive/10 text-destructive" : m.kind === "question" ? "border-2 border-brand/30 bg-soft" : "bg-muted")}>
        {m.kind === "question" && (
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span className="font-semibold">Question {(m.question_index ?? 0) + 1} of {m.total}</span>
            {m.question_kind && <Badge tone="info">{KIND[m.question_kind] ?? m.question_kind}</Badge>}
            {m.focus && <Badge>{m.focus}</Badge>}
          </div>
        )}
        {m.kind === "error" && <AlertTriangle className="mb-1 size-4" />}
        {m.kind === "feedback" && m.scores ? <Feedback scores={m.scores} /> : <Markdown text={m.content} />}
        {m.kind === "summary" && m.clarity != null && m.evidence != null && (
          <div className="mt-3 grid grid-cols-2 gap-4"><Meter label="Average clarity" value={m.clarity} /><Meter label="Average evidence" value={m.evidence} /></div>
        )}
      </div>
    </div>
  );
}

export function Messages({ messages, waiting }: { messages: Message[]; waiting: string }) {
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, waiting]);
  return (
    <div className="grid gap-5 text-[14.5px] leading-relaxed">
      {messages.map((m, i) => <Bubble key={`${m.at}-${i}`} m={m} />)}
      {waiting && (
        <div className="flex items-center gap-3"><Avatar /><span className="flex items-center gap-2 rounded-3xl bg-muted px-4 py-3 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />{waiting}</span></div>
      )}
      <div ref={end} />
    </div>
  );
}
