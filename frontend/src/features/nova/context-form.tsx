import { useEffect, useState } from "react";
import { JobPicker, type PickedJob } from "@/components/job-picker";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input, Textarea } from "@/components/ui/input";
import { Tabs } from "@/components/ui/tabs";
import type { ContextInput } from "@/features/nova/types";
import type { ResumeSummary } from "@/features/resume/types";
import { api } from "@/lib/api";

type Source = "applied" | "any" | "paste" | "none";
const LIBRARY = "library";

/** Choose the resume and the job a chat is about. */
export function ContextForm({ initialJob, submitLabel, busy, onSubmit }: { initialJob?: PickedJob | null; submitLabel: string; busy: boolean; onSubmit: (context: ContextInput) => void }) {
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [resume, setResume] = useState<string>(LIBRARY);
  const [source, setSource] = useState<Source>(initialJob ? "any" : "applied");
  const [job, setJob] = useState<PickedJob | null>(initialJob ?? null);
  const [description, setDescription] = useState("");
  const [title, setTitle] = useState("");
  const [company, setCompany] = useState("");

  useEffect(() => {
    api<ResumeSummary[]>("/resumes").then((list) => {
      setResumes(list);
      if (list[0]) setResume(String(list[0].id));
    }).catch(() => {});
  }, []);

  const ready = source === "none" || (source === "paste" ? description.trim().split(/\s+/).length >= 20 : job !== null);
  function submit() {
    const resume_id = resume === LIBRARY ? null : Number(resume);
    if (source === "paste") onSubmit({ resume_id, job_description: description, job_title: title || null, company: company || null });
    else if (source === "none") onSubmit({ resume_id });
    else onSubmit({ resume_id, job_id: job?.id ?? null });
  }

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <span className="text-sm font-bold">Resume</span>
        <Combobox label="Resume" value={resume} onChange={(v) => setResume(v ?? LIBRARY)} searchPlaceholder="Search your resumes"
          options={[...resumes.map((r) => ({ value: String(r.id), label: r.label, hint: "Saved resume", group: "Saved resumes" })), { value: LIBRARY, label: "Profile and all my projects", hint: "Everything in your library", group: "Library" }]} />
      </div>
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold">Job</span>
          <Tabs variant="segment" label="Job source" value={source} onChange={(s) => { setSource(s); if (s === "paste" || s === "none") setJob(null); }}
            items={[{ key: "applied", label: "Applied" }, { key: "any", label: "Any job" }, { key: "paste", label: "Paste JD" }, { key: "none", label: "None" }]} />
        </div>
        {(source === "applied" || source === "any") && <JobPicker key={source} tab={source === "applied" ? "applied" : "all"} value={job} onChange={setJob} />}
        {source === "paste" && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <Input aria-label="Job title" placeholder="Job title" value={title} onChange={(e) => setTitle(e.target.value)} />
              <Input aria-label="Company" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
            </div>
            <Textarea aria-label="Job description" placeholder="Paste the job description (at least 20 words)" value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-36 font-sans text-[13px]" />
          </>
        )}
        {source === "none" && <p className="text-xs text-muted-foreground">Chat about your resume in general. You can add a job later.</p>}
      </div>
      <Button size="lg" disabled={!ready || busy} onClick={submit}>{submitLabel}</Button>
    </div>
  );
}
