export interface Scores {
  clarity: number;
  evidence: number;
  feedback: string;
  stronger_answer: string;
  follow_up: string;
  references: { projects: string[]; skills: string[]; numbers: string[] };
  scored_by: string;
}

export interface Message {
  role: "user" | "assistant";
  content: string;
  kind: "chat" | "hello" | "context" | "interview" | "question" | "answer" | "feedback" | "summary" | "error";
  at: string;
  question_index?: number;
  total?: number;
  question_kind?: string;
  focus?: string;
  scores?: Scores;
  clarity?: number;
  evidence?: number;
  pending?: boolean; // shown before the server confirms
}

export interface ChatSummary {
  id: number;
  title: string;
  job_id: number | null;
  resume_id: number | null;
  created_at: string;
  updated_at: string;
  preview: string;
  interviewing: boolean;
}

export interface ChatContext {
  resume_label: string;
  job_title: string | null;
  company: string | null;
  job_description: string;
  projects: { name: string; tech: string }[];
}

export interface Chat extends ChatSummary {
  messages: Message[];
  context: ChatContext;
  interview: { index: number; total: number; provider: string | null } | null;
}

export interface Prompt {
  id: number;
  title: string;
  tag: string;
  body: string;
}

export interface ContextInput {
  resume_id: number | null;
  job_id?: number | null;
  job_description?: string | null;
  job_title?: string | null;
  company?: string | null;
}
