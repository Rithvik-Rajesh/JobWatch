import { ArrowUp, LoaderCircle, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import type { Question, Session, Turn } from "@/features/nova/types";
import { cn } from "@/lib/utils";

const KIND: Record<Question["kind"], string> = { project: "Your project", technical: "Technical", behavioral: "Behavioral", role: "Role fit" };

export function Meter({ label, value }: { label: string; value: number }) {
  const tone = value >= 4 ? "bg-success" : value >= 3 ? "bg-warning" : "bg-destructive";
  return (
    <div className="grid gap-1">
      <div className="flex justify-between text-xs"><span className="font-semibold">{label}</span><span className="tabular-nums text-muted-foreground">{value}/5</span></div>
      <div className="flex gap-1" role="img" aria-label={`${label} ${value} out of 5`}>
        {[1, 2, 3, 4, 5].map((n) => <span key={n} className={cn("h-1.5 flex-1 rounded-full", n <= value ? tone : "bg-muted")} />)}
      </div>
    </div>
  );
}

function NovaBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand to-fuchsia-500 text-white"><Sparkles className="size-4" /></span>
      <div className="min-w-0 max-w-[85%] rounded-3xl rounded-tl-md bg-muted px-4 py-3">{children}</div>
    </div>
  );
}

function QuestionBubble({ q, index, total }: { q: Question; index: number; total: number }) {
  return (
    <NovaBubble>
      <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <span className="font-semibold">Question {index + 1} of {total}</span>
        <Badge tone="info">{KIND[q.kind]}</Badge>
        {q.focus && <Badge>{q.focus}</Badge>}
      </div>
      <p className="text-[15px] leading-relaxed">{q.question}</p>
    </NovaBubble>
  );
}

function FeedbackBubble({ turn }: { turn: Turn }) {
  const refs = [...turn.references.projects, ...turn.references.skills, ...turn.references.numbers];
  return (
    <NovaBubble>
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-4">
          <Meter label="Clarity" value={turn.clarity} />
          <Meter label="Project evidence" value={turn.evidence} />
        </div>
        <p className="text-sm leading-relaxed">{turn.feedback}</p>
        {refs.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground">You used</span>
            {refs.map((r) => <Badge key={r} tone="success">{r}</Badge>)}
          </div>
        ) : <p className="text-xs text-muted-foreground">No project, skill or number from your resume was mentioned.</p>}
        {turn.stronger_answer && (
          <details className="rounded-2xl bg-card p-3 text-sm">
            <summary className="text-xs font-semibold text-brand">A stronger opening</summary>
            <p className="mt-2 leading-relaxed">{turn.stronger_answer}</p>
          </details>
        )}
        {turn.follow_up && <p className="text-sm italic text-muted-foreground">They might follow up: “{turn.follow_up}”</p>}
        <span className="text-[11px] text-muted-foreground">Scored by {turn.scored_by}</span>
      </div>
    </NovaBubble>
  );
}

function AnswerBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] whitespace-pre-wrap rounded-3xl rounded-tr-md bg-primary px-4 py-3 text-[15px] leading-relaxed text-primary-foreground">{text}</p>
    </div>
  );
}

/** The interview as a conversation: question, your answer, Nova's feedback, next question. */
export function NovaChat({ session, onAnswer, busy }: { session: Session; onAnswer: (index: number, answer: string) => Promise<void>; busy: boolean }) {
  const [draft, setDraft] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const answered = new Set(session.turns.map((t) => t.question_index));
  const next = session.questions.findIndex((_, i) => !answered.has(i));
  const finished = next === -1;

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [session.turns.length, busy]);

  async function send() {
    const text = draft.trim();
    if (!text || finished) return;
    await onAnswer(next, text);
    setDraft("");
  }

  const items: React.ReactNode[] = [];
  session.questions.forEach((q, i) => {
    const turn = session.turns.find((t) => t.question_index === i);
    if (!turn && i !== next) return;
    items.push(<QuestionBubble key={`q${i}`} q={q} index={i} total={session.questions.length} />);
    if (turn) items.push(<AnswerBubble key={`a${i}`} text={turn.answer} />, <FeedbackBubble key={`f${i}`} turn={turn} />);
  });

  return (
    <div className="grid gap-4">
      <div className="grid gap-5">
        {items}
        {busy && (
          <NovaBubble>
            <span className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Nova is reading your answer…</span>
          </NovaBubble>
        )}
        {finished && !busy && (
          <NovaBubble><p className="text-sm">That&apos;s every question. Your average scores are at the top. Start another round any time.</p></NovaBubble>
        )}
        <div ref={end} />
      </div>
      {!finished && (
        <div className="sticky bottom-4 flex items-end gap-2 rounded-[28px] border bg-card/95 p-2 pl-4 shadow-xl shadow-black/10 backdrop-blur">
          <Textarea aria-label="Your answer" value={draft} onChange={(e) => setDraft(e.target.value)} disabled={busy}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void send(); } }}
            placeholder="Answer as you would in the interview: name the project, what you did, and the result. ⌘↵ to send"
            className="field-sizing-content max-h-60 min-h-12 flex-1 border-0 bg-transparent px-0 font-sans text-[15px] focus-visible:ring-0" />
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => onAnswer(next, "(skipped)")} title="Skip this question">Skip</Button>
          <Button size="icon" disabled={busy || !draft.trim()} onClick={send} aria-label="Send answer"><ArrowUp /></Button>
        </div>
      )}
    </div>
  );
}
