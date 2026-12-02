import { useState, type FormEvent } from "react";
import { Brand } from "@/components/layout/brand";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { errorMessage, login } from "@/lib/api";

export function LoginPage({ onSuccess }: { onSuccess: () => void }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      if (await login(username, password)) onSuccess();
      else setError("Invalid username or password");
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-sm p-8">
        <form onSubmit={submit} className="grid gap-3.5">
          <Brand />
          <p className="text-xs text-muted-foreground">Sign in to track your job search</p>
          <Input aria-label="Username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
          <Input aria-label="Password" type="password" autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Button type="submit">Sign in</Button>
          <Notice message={error} />
        </form>
      </Card>
    </main>
  );
}
