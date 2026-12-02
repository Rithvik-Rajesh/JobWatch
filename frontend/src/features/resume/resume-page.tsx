import type { Shell } from "@/app";
import { AppHeader } from "@/components/layout/app-header";
import { Notice } from "@/components/ui/notice";
import { Tabs } from "@/components/ui/tabs";
import { ProfileTab } from "@/features/resume/profile-tab";
import { ProjectsTab } from "@/features/resume/projects-tab";
import { ResumeEditor } from "@/features/resume/resume-editor";
import { ResumesTab } from "@/features/resume/resumes-tab";
import { useDraft } from "@/features/resume/use-draft";
import { useLibrary } from "@/features/resume/use-library";
import { useStored } from "@/lib/storage";

type Tab = "resumes" | "projects" | "profile";

export function ResumePage(shell: Shell) {
  const lib = useLibrary();
  const drafts = useDraft();
  const [tab, setTab] = useStored<Tab>("resumeTab", "resumes");

  function startNew() {
    if (!lib.library) return;
    if (lib.dirty && !confirm("Your profile or projects have unsaved changes. Start the resume from them anyway?")) return;
    drafts.start(lib.library);
  }

  function back() {
    if (drafts.dirty && !confirm("Leave without saving this resume?")) return;
    drafts.close();
  }

  const counts = { resumes: drafts.resumes?.length, projects: lib.library?.projects.length };

  return (
    <>
      <AppHeader page="resume" {...shell} />
      <main className="mx-auto grid max-w-[1400px] grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-16 pt-10 sm:px-6">
        {drafts.draft ? (
          <ResumeEditor drafts={drafts} library={lib.library} onBack={back} />
        ) : (
          <>
            <header className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h1 className="text-4xl font-extrabold sm:text-5xl">Resume</h1>
                <p className="mt-2 text-base text-muted-foreground">Keep your details and projects once, then build a tailored resume for each job.</p>
              </div>
            </header>
            <div className="border-b pb-3">
              <Tabs label="Resume sections" value={tab} onChange={setTab} items={[
                { key: "resumes", label: "My resumes", count: counts.resumes },
                { key: "projects", label: "Projects", count: counts.projects },
                { key: "profile", label: "Profile" },
              ]} />
            </div>
            <Notice message={drafts.error} onDismiss={drafts.clearError} />
            {tab === "resumes" && <ResumesTab drafts={drafts} onNew={startNew} ready={lib.library !== null} />}
            {tab === "projects" && <ProjectsTab lib={lib} />}
            {tab === "profile" && <ProfileTab lib={lib} />}
          </>
        )}
      </main>
    </>
  );
}
