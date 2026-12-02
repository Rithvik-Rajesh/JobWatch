import * as Primitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  /** Sits beside the close button, e.g. a status badge. */
  aside?: React.ReactNode;
  /** Full-width strip under the header, e.g. a progress bar or toolbar. */
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function Dialog({ open, onClose, title, description, aside, toolbar, footer, children, className }: Props) {
  return (
    <Primitive.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" />
        <Primitive.Content
          aria-describedby={undefined}
          className={cn(
            "fixed left-1/2 top-4 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-1rem)] max-w-5xl -translate-x-1/2 flex-col overflow-hidden rounded-[28px] border bg-card shadow-2xl outline-none sm:top-8 sm:max-h-[calc(100dvh-4rem)]",
            className,
          )}
        >
          <header className="flex items-center gap-3 px-6 pb-4 pt-5">
            <div className="min-w-0 flex-1">
              <Primitive.Title className="text-xl font-bold tracking-tight">{title}</Primitive.Title>
              {description && <div className="text-xs text-muted-foreground">{description}</div>}
            </div>
            {aside}
            <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close">
              <X />
            </Button>
          </header>
          {toolbar}
          <div className="min-h-0 flex-1 overflow-auto border-t p-5">{children}</div>
          {footer && <footer className="flex items-center justify-between gap-3 border-t px-5 py-3">{footer}</footer>}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
