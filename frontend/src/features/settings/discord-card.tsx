import { BellRing, Copy, ExternalLink, Send, Unplug } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, errorMessage } from "@/lib/api";

type DiscordStatus = {
  configured: boolean;
  connected: boolean;
  redirect_uri: string;
  webhook_name?: string | null;
  channel_url?: string | null;
  connected_at?: string;
  last_sent_at?: string | null;
  last_error?: string | null;
};

const CONNECT_URL = "/api/v1/integrations/discord/connect";
const RESULTS: Record<string, string> = {
  connected: "Discord connected. New jobs will be posted after each fetch.",
  cancelled: "Discord connection was cancelled.",
  invalid: "That Discord link expired. Press Add to Discord again.",
  failed: "Discord did not finish connecting. Try again.",
};

/** Post new jobs to a Discord channel when a fetch completes (OAuth incoming webhook). */
export function DiscordCard() {
  const [data, setData] = useState<DiscordStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(() => RESULTS[new URLSearchParams(location.search).get("discord") ?? ""] ?? "");

  const load = useCallback(() => api<DiscordStatus>("/integrations/discord").then(setData).catch((e) => setStatus(errorMessage(e))), []);
  useEffect(() => {
    load();
    // Drop ?discord=… left by the OAuth redirect so a reload does not repeat the message.
    if (location.search.includes("discord=")) history.replaceState(null, "", location.pathname);
  }, [load]);

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setStatus("");
    try {
      await fn();
      setStatus(done);
      await load();
    } catch (e) {
      setStatus(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (!data?.configured) return null;

  return (
    <Card className="grid gap-3 p-5" aria-labelledby="discord-title">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-soft text-brand"><BellRing className="size-5" /></span>
        <div className="mr-auto">
          <h2 id="discord-title" className="text-lg font-bold">Discord notifications</h2>
          <p className="text-sm text-muted-foreground">
            {data.connected
              ? <>Posting new jobs to <b>{data.webhook_name || "your channel"}</b> when a fetch finishes.</>
              : "Get new jobs in a Discord channel when a fetch finishes."}
          </p>
        </div>
        {data.connected ? (
          <div className="flex flex-wrap gap-2">
            {data.channel_url && <Button asChild variant="ghost" size="sm"><a href={data.channel_url} target="_blank" rel="noreferrer"><ExternalLink />Open channel</a></Button>}
            <Button variant="outline" size="sm" disabled={busy} onClick={() => act(() => api("/integrations/discord/test", { method: "POST" }), "Test message sent.")}><Send />Send test</Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => act(() => api("/integrations/discord", { method: "DELETE" }), "Discord disconnected.")}><Unplug />Disconnect</Button>
          </div>
        ) : (
          <Button asChild><a href={CONNECT_URL}>Add to Discord</a></Button>
        )}
      </div>
      {data.connected && data.last_error && <p className="text-sm text-destructive">{data.last_error}</p>}
      {!data.connected && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          In your Discord app's OAuth2 settings, add this exact redirect:
          <code className="rounded bg-muted px-1.5 py-0.5">{data.redirect_uri}</code>
          <Button variant="ghost" size="icon-xs" aria-label="Copy redirect" onClick={() => navigator.clipboard.writeText(data.redirect_uri).then(() => setStatus("Redirect copied."))}><Copy /></Button>
        </p>
      )}
      <p role="status" className="text-xs text-muted-foreground empty:hidden">{status}</p>
    </Card>
  );
}
