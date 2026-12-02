import { Notice } from "@/components/ui/notice";
import { Skeleton } from "@/components/ui/skeleton";
import type { Library } from "@/features/resume/use-library";
import { SaveBar } from "@/features/resume/save-bar";
import { AwardsEditor, EducationEditor, ExperienceEditor, HeaderEditor, LayoutEditor, SkillsEditor, SummaryEditor } from "@/features/resume/sections";

/** Your primary details. Every new resume starts as a copy; saved resumes keep their own wording. */
export function ProfileTab({ lib }: { lib: Library }) {
  if (!lib.library) return <div className="grid gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div>;
  const props = { content: lib.library, set: lib.edit, headings: true };
  return (
    <div className="grid max-w-3xl gap-3">
      <p className="px-1 text-sm text-muted-foreground">
        New resumes start from these details and this layout. Changing them later does not alter resumes you have already saved.
        Wrap words in <code className="rounded bg-muted px-1">**double asterisks**</code> to make them bold.
      </p>
      <Notice message={lib.error} onDismiss={lib.clearError} />
      <HeaderEditor {...props} />
      <SummaryEditor {...props} />
      <EducationEditor {...props} />
      <SkillsEditor {...props} />
      <ExperienceEditor {...props} />
      <AwardsEditor {...props} />
      <LayoutEditor {...props} />
      <SaveBar what="profile" dirty={lib.dirty} busy={lib.busy} notice={lib.notice} onSave={lib.save} onDiscard={lib.discard} />
    </div>
  );
}
