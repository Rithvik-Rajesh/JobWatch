import { CheckCircle2, Eye, FileUp, Gauge, LoaderCircle, Search, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import type { Shell } from "@/app";
import { AppHeader } from "@/components/layout/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { Empty } from "@/components/ui/empty";
import { Input, Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { Progress } from "@/components/ui/progress";
import { ScoreRing } from "@/components/ui/score-ring";
import { Tabs } from "@/components/ui/tabs";
import { RecruiterScan } from "@/features/ats/recruiter-scan";
import type { ScanReport } from "@/features/ats/scan-types";
import type { AtsReport, Category } from "@/features/ats/types";
import type { ResumeSummary } from "@/features/resume/types";
import { api, apiBlob, errorMessage } from "@/lib/api";
import { Link } from "@/lib/router";
import type { JobList } from "@/lib/types";
import { cn } from "@/lib/utils";

type ResumeSource = "saved" | "upload";
type JobSource = "stored" | "paste";

function JobPicker({ value, onChange }: { value: { id: number; label: string } | null; onChange: (job: { id: number; label: string } | null) => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<JobList["items"]>([]);
  useEffect(() => {
    if (query.trim().length < 2) return setResults([]);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: query.trim(), tab: "all", page_size: "8", page: "1" });
      api<JobList>(`/jobs?${params}`).then((data) => setResults(data.items)).catch(() => setResults([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  if (value)
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-muted p-3">
        <span className="min-w-0 flex-1 truncate font-semibold">{value.label}</span>
        <Button variant="ghost" size="xs" onClick={() => onChange(null)}>Change</Button>
      </div>
    );
  return (
    <div className="grid gap-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Search your jobs" placeholder="Search jobs by title, company or skill" value={query} onChange={(e) => setQuery(e.target.value)} className="pl-9" />
      </div>
      {results.length > 0 && (
        <ul className="grid max-h-64 gap-1 overflow-auto">
          {results.map((job) => (
            <li key={job.id}>
              <button type="button" onClick={() => onChange({ id: job.id, label: `${job.title} · ${job.company.name}` })} className="w-full rounded-xl px-3 py-2 text-left hover:bg-muted">
                <span className="block truncate font-semibold">{job.title}</span>
                <span className="block truncate text-xs text-muted-foreground">{job.company.name} · {job.location_text || "India"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.trim().length >= 2 && !results.length && <p className="px-1 text-xs text-muted-foreground">No jobs match.</p>}
    </div>
  );
}

function Terms({ items, tone }: { items: string[]; tone: "success" | "danger" }) {
  if (!items.length) return null;
  return <div className="flex flex-wrap gap-1.5">{items.map((item) => <Badge key={item} tone={tone}>{item}</Badge>)}</div>;
}

function CategoryRow({ c }: { c: Category }) {
  const pct = Math.round(c.score * 100);
  return (
    <div className="grid gap-2 border-b pb-4 last:border-0 last:pb-0">
      <div className="flex items-baseline gap-2">
        <b className="font-semibold">{c.label}</b>
        <span className="text-xs text-muted-foreground">{c.detail}</span>
        <span className="ml-auto text-sm font-bold tabular-nums">{pct}%</span>
        <span className="w-14 text-right text-xs text-muted-foreground">{c.weight} pts</span>
      </div>
      <Progress label={c.label} total={100} segments={[{ value: pct, className: pct >= 75 ? "bg-success" : pct >= 50 ? "bg-warning" : "bg-destructive" }]} />
      {c.missing.length > 0 && <div className="grid gap-1"><span className="text-[11px] font-semibold text-muted-foreground">Missing</span><Terms items={c.missing} tone="danger" /></div>}
      {c.matched.length > 0 && <div className="grid gap-1"><span className="text-[11px] font-semibold text-muted-foreground">Found</span><Terms items={c.matched} tone="success" /></div>}
    </div>
  );
}

export function AtsPage(shell: Shell) {
  const [resumeSource, setResumeSource] = useState<ResumeSource>("saved");
  const [jobSource, setJobSource] = useState<JobSource>("stored");
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [resumeId, setResumeId] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [job, setJob] = useState<{ id: number; label: string } | null>(null);
  const [description, setDescription] = useState("");
  const [title, setTitle] = useState("");
  const [report, setReport] = useState<AtsReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState<{ report: ScanReport; data: ArrayBuffer } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api<ResumeSummary[]>("/resumes").then((list) => {
      setResumes(list);
      setResumeId((id) => id ?? list[0]?.id ?? null);
      if (!list.length) setResumeSource("upload");
    }).catch((e) => setError(errorMessage(e)));
  }, []);

  const haveResume = resumeSource === "saved" ? resumeId !== null : file !== null;
  const haveJob = jobSource === "stored" ? job !== null : description.trim().split(/\s+/).length >= 20;

  async function check() {
    const form = new FormData();
    if (resumeSource === "saved" && resumeId !== null) form.set("resume_id", String(resumeId));
    if (resumeSource === "upload" && file) form.set("resume_file", file);
    if (jobSource === "stored" && job) form.set("job_id", String(job.id));
    if (jobSource === "paste") {
      form.set("job_description", description);
      if (title.trim()) form.set("job_title", title.trim());
    }
    setBusy(true);
    setError("");
    try {
      setReport(await api<AtsReport>("/ats/score", { method: "POST", body: form }));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function scanResume() {
    setScanning(true);
    setError("");
    try {
      const pdf = resumeSource === "upload" && file ? file : await apiBlob(`/resumes/${resumeId}/pdf?inline=true`);
      const form = new FormData();
      form.set("resume_file", pdf, resumeSource === "upload" && file ? file.name : "resume.pdf");
      const report = await api<ScanReport>("/ats/scan", { method: "POST", body: form });
      setScan({ report, data: await pdf.arrayBuffer() });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setScanning(false);
    }
  }

  return (
    <>
      <AppHeader page="ats" {...shell} />
      <main className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-16 pt-10 sm:px-6">
        <header>
          <h1 className="text-4xl font-extrabold sm:text-5xl">ATS match</h1>
          <p className="mt-2 max-w-2xl text-base text-muted-foreground">See how well a resume matches a job the way an applicant tracking system reads it: as plain text, scanned for the job's skills and keywords.</p>
        </header>

        <div className="grid gap-4 md:grid-cols-2">
          <Card className="grid content-start gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">1. Resume</h2>
              <Tabs variant="segment" label="Resume source" value={resumeSource} onChange={setResumeSource} items={[{ key: "saved", label: "Saved" }, { key: "upload", label: "Upload" }]} />
            </div>
            {resumeSource === "saved" ? (
              resumes.length ? (
                <select aria-label="Saved resume" value={resumeId ?? ""} onChange={(e) => setResumeId(Number(e.target.value))} className="h-10 rounded-full border bg-card px-4 text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30">
                  {resumes.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </select>
              ) : (
                <p className="text-sm text-muted-foreground">No saved resumes yet. <Link href="/resume" className="font-semibold text-brand hover:underline">Build one</Link> or upload a file.</p>
              )
            ) : (
              <label className={cn("grid cursor-pointer place-items-center gap-2 rounded-2xl border-2 border-dashed p-6 text-center transition-colors hover:border-foreground/30", file && "border-success/50 bg-success/5")}>
                <FileUp className="size-6 text-muted-foreground" />
                <span className="text-sm font-semibold">{file ? file.name : "Choose a PDF or text file"}</span>
                <span className="text-xs text-muted-foreground">Up to 5 MB. Image-only PDFs cannot be read.</span>
                <input type="file" accept=".pdf,.txt,.md,.tex,application/pdf,text/plain" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </label>
            )}
          </Card>

          <Card className="grid content-start gap-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">2. Job</h2>
              <Tabs variant="segment" label="Job source" value={jobSource} onChange={setJobSource} items={[{ key: "stored", label: "From JobWatch" }, { key: "paste", label: "Paste" }]} />
            </div>
            {jobSource === "stored" ? (
              <JobPicker value={job} onChange={setJob} />
            ) : (
              <>
                <Input aria-label="Job title" placeholder="Job title (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
                <Textarea aria-label="Job description" placeholder="Paste the full job description" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-40 font-sans text-[13px]" />
              </>
            )}
          </Card>
        </div>

        <div className="flex items-center gap-3">
          <Button size="lg" disabled={!haveResume || !haveJob || busy} onClick={check}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Gauge />}Check match
          </Button>
          <Button size="lg" variant="outline" disabled={!haveResume || scanning} onClick={scanResume} title="See what a recruiter reads first. Needs only the resume.">
            {scanning ? <LoaderCircle className="animate-spin" /> : <Eye />}Recruiter scan
          </Button>
          {!haveJob && jobSource === "paste" && <span className="text-xs text-muted-foreground">Paste at least 20 words.</span>}
        </div>
        <Notice message={error} onDismiss={() => setError("")} />

        {scan && <RecruiterScan data={scan.data} report={scan.report} />}

        {report ? (
          <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <Card className="grid justify-items-center gap-4 p-6 text-center">
              <ScoreRing value={report.score} label="Match score" />
              {report.job && <p className="text-sm font-semibold">{report.job}</p>}
              <p className="text-xs text-muted-foreground">A guide, not a verdict: real ATS products weigh things differently. The missing terms are the useful part.</p>
              <ul className="grid w-full gap-2 text-left">
                {report.checks.map((c) => (
                  <li key={c.label} className="flex items-start gap-2 text-sm" title={c.detail}>
                    {c.passed ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" />}
                    <span>{c.label}{!c.passed && <span className="block text-xs text-muted-foreground">{c.detail}</span>}</span>
                  </li>
                ))}
              </ul>
            </Card>
            <div className="grid gap-4">
              {report.suggestions.length > 0 && (
                <Card className="grid gap-2 p-5">
                  <h3 className="font-bold">What to change</h3>
                  <ul className="grid list-disc gap-1.5 pl-5 text-sm">{report.suggestions.map((s) => <li key={s}>{s}</li>)}</ul>
                  <Link href="/resume" className="mt-1 text-sm font-semibold text-brand hover:underline">Tailor a resume →</Link>
                </Card>
              )}
              <Card className="grid gap-4 p-5">
                <h3 className="font-bold">Breakdown</h3>
                {report.categories.map((c) => <CategoryRow key={c.key} c={c} />)}
              </Card>
              <Disclosure title="Text the ATS reads" aside={<span className="text-xs text-muted-foreground">{report.resume_words} words</span>}>
                <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-muted p-3 font-sans text-xs leading-relaxed">{report.resume_text}</pre>
              </Disclosure>
            </div>
          </div>
        ) : (
          !scan && <Empty icon={<Gauge />} title="No check yet" description="Choose a resume and a job to check the match, or run a recruiter scan on the resume alone." />
        )}
      </main>
    </>
  );
}
