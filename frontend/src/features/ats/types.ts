export interface Category { key: string; label: string; score: number; weight: number; matched: string[]; missing: string[]; detail: string }
export interface Check { label: string; passed: boolean; detail: string }
export interface AtsReport {
  score: number;
  categories: Category[];
  checks: Check[];
  suggestions: string[];
  resume_words: number;
  required_years: number | null;
  job: string | null;
  resume_text: string;
}
