import { EmptyState } from "@/components/spectrumui/blocks/empty-states/empty-state-kit";
import { cn } from "@/lib/utils";

/** The app's one "nothing here" panel, built on the Spectrum UI empty-state kit. */
export function Empty({ icon, title, description, actions, className }: { icon: React.ReactNode; title: string; description?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-dashed bg-card px-4 py-8", className)}>
      <EmptyState icon={icon} medallionSize="sm" backdrop="rings" title={title} description={description} actions={actions} />
    </div>
  );
}
