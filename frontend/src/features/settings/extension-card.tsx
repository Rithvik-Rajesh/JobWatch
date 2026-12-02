import { CheckCircle2, Puzzle, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { api } from "@/lib/api";

/** How to install the browser extension, and whether the server side is ready for it. */
export function ExtensionCard() {
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => {
    api<{ token_configured: boolean }>("/extension/status").then((s) => setReady(s.token_configured)).catch(() => setReady(null));
  }, []);

  return (
    <Card className="grid gap-3 p-5" aria-labelledby="extension-title">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-soft text-brand"><Puzzle className="size-5" /></span>
        <div className="mr-auto">
          <h2 id="extension-title" className="text-lg font-bold">Browser extension</h2>
          <p className="text-sm text-muted-foreground">Save a job from LinkedIn, Naukri, Wellfound or any careers page in one click, and fill application forms from your profile.</p>
        </div>
        {ready !== null && (
          <span className={ready ? "flex items-center gap-1.5 text-sm font-semibold text-success" : "flex items-center gap-1.5 text-sm font-semibold text-warning"}>
            {ready ? <CheckCircle2 className="size-4" /> : <XCircle className="size-4" />}{ready ? "Capture token set" : "No capture token yet"}
          </span>
        )}
      </div>
      <ol className="grid list-decimal gap-1.5 pl-5 text-sm">
        <li>Create a token: <code className="rounded bg-muted px-1.5 py-0.5 text-xs">python3 -c "import secrets; print(secrets.token_urlsafe(32))"</code></li>
        <li>Put it in <code className="rounded bg-muted px-1.5 py-0.5 text-xs">backend/.env</code> as <code className="rounded bg-muted px-1.5 py-0.5 text-xs">JOBWATCH_CAPTURE_TOKEN=…</code> and restart JobWatch.</li>
        <li>In Chrome, open <code className="rounded bg-muted px-1.5 py-0.5 text-xs">chrome://extensions</code>, turn on Developer mode, choose <b>Load unpacked</b> and pick the <code className="rounded bg-muted px-1.5 py-0.5 text-xs">extension</code> folder of this project.</li>
        <li>Open the extension's options, paste the same token and press <b>Test connection</b>.</li>
      </ol>
    </Card>
  );
}
