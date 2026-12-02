export interface Question { question: string; kind: "project" | "technical" | "behavioral" | "role"; focus: string }
export interface Turn {
  question_index: number;
  answer: string;
  clarity: number;
  evidence: number;
  feedback: string;
  stronger_answer: string;
  follow_up: string;
  references: { projects: string[]; skills: string[]; numbers: string[] };
  scored_by: string;
  at: string;
}
export interface SessionSummary {
  id: number; title: string; job_id: number | null; resume_id: number | null; provider: string | null;
  created_at: string; answered: number; total: number; clarity: number | null; evidence: number | null;
}
export interface Session extends SessionSummary {
  questions: Question[];
  turns: Turn[];
  context: { job_title: string | null; company: string | null; resume_label: string; projects: { name: string; tech: string }[] };
}
