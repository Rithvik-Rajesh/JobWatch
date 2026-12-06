export interface Job {
  id: number;
  title: string;
  apply_url: string | null;
  location_text: string | null;
  company: { name: string };
  experience_min_years: string | number | null;
  experience_max_years: string | number | null;
  is_fresher_role: boolean | null;
  fresher_reason: string | null;
  is_new: boolean;
  status: { key: string; label: string };
  first_seen_at: string;
}

export interface JobList {
  items: Job[];
  total: number;
  page: number;
}

export interface Company {
  id: number;
  name: string;
  jobs: number;
  last_success_at: string | null;
}

export interface Verdict {
  verdict: boolean | null;
  reason: string;
  provider?: string;
}

export interface ReviewJob {
  job_id: number;
  title: string;
  company: string;
  location: string | null;
  description: string;
  preliminary: Verdict | null;
  llm: Verdict | null;
  llm_status: string;
}

export interface SiteResult {
  site: string;
  status: string;
  in_scope: number;
  new: number;
  error: string | null;
}

export interface Activity {
  stage: string;
  site: string;
  title?: string;
  verdict?: boolean | null;
  provider?: string;
  reason?: string;
}

export interface FetchState {
  running: boolean;
  paused?: boolean;
  started_at: string | null;
  finished_at: string | null;
  total: number;
  done: number;
  new_jobs: number;
  stored_jobs?: number;
  jobs_found: number;
  ai_checked: number;
  rules_checked: number;
  classifier_running: boolean;
  llm_done: number;
  india_jobs: number;
  current: string[];
  pending: string[];
  sites: SiteResult[];
  activity: Activity[];
  jobs: ReviewJob[];
}

export interface ClassifierConfig {
  rejection_words: string[];
  acceptance_words: string[];
  description_phrases: string[];
  prompt: string;
  [key: string]: unknown;
}

export interface ScraperCheck {
  ok: boolean;
  at?: string;
  sampled?: number | null;
  reason?: string | null;
  resumed?: boolean;
}

export interface ScraperSite {
  id: number;
  label: string;
  platform: string;
  status: string;
  reason?: string | null;
  pause_reason?: string | null;
  checkable: boolean;
  check: ScraperCheck | null;
  requestError?: string | null;
}

export interface ScraperCompany {
  company: string;
  sites: ScraperSite[];
}
