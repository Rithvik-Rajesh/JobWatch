import { useCallback, useEffect, useState } from "react";
import type { Chat, ChatSummary, ContextInput, Message, Prompt } from "@/features/nova/types";
import { api, errorMessage } from "@/lib/api";

const send = (method: string, body?: unknown) => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

/** Chats, the open chat, and saved prompts. */
export function useNova() {
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [chat, setChat] = useState<Chat | null>(null);
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [busy, setBusy] = useState<"" | "sending" | "creating" | "interview">("");
  const [error, setError] = useState("");

  const refresh = useCallback(() => api<ChatSummary[]>("/nova/chats").then(setChats).catch((e) => setError(errorMessage(e))), []);
  const loadPrompts = useCallback(() => api<Prompt[]>("/nova/prompts").then(setPrompts).catch((e) => setError(errorMessage(e))), []);
  useEffect(() => {
    void refresh();
    void loadPrompts();
  }, [refresh, loadPrompts]);

  async function run<T>(kind: typeof busy, action: () => Promise<T>): Promise<T | undefined> {
    setBusy(kind);
    setError("");
    try {
      return await action();
    } catch (e) {
      setError(errorMessage(e));
      return undefined;
    } finally {
      setBusy("");
    }
  }

  const apply = (result: { messages: Message[]; chat: Chat }) => {
    setChat(result.chat);
    void refresh();
  };

  return {
    chats, chat, prompts, busy, error,
    clearError: () => setError(""),
    close: () => setChat(null),
    open: (id: number) => run("creating", async () => setChat(await api<Chat>(`/nova/chats/${id}`))),
    create: (context: ContextInput) =>
      run("creating", async () => {
        const created = await api<Chat>("/nova/chats", send("POST", context));
        setChat(created);
        void refresh();
        return created;
      }),
    updateContext: (context: ContextInput) =>
      run("creating", async () => {
        if (!chat) return;
        setChat(await api<Chat>(`/nova/chats/${chat.id}`, send("PATCH", { ...context, change_context: true })));
        void refresh();
      }),
    rename: (title: string) =>
      run("", async () => {
        if (!chat) return;
        setChat(await api<Chat>(`/nova/chats/${chat.id}`, send("PATCH", { title })));
        void refresh();
      }),
    remove: (id: number) =>
      run("", async () => {
        await api(`/nova/chats/${id}`, { method: "DELETE" });
        if (chat?.id === id) setChat(null);
        void refresh();
      }),
    sendMessage: (content: string) =>
      run(content.trim().toLowerCase() === "/interview" ? "interview" : "sending", async () => {
        if (!chat) return;
        // Show the message straight away; the server's copy replaces it.
        const optimistic: Message = { role: "user", content, kind: "chat", at: new Date().toISOString(), pending: true };
        if (!content.startsWith("/")) setChat({ ...chat, messages: [...chat.messages, optimistic] });
        try {
          apply(await api(`/nova/chats/${chat.id}/messages`, send("POST", { content })));
        } catch (e) {
          setChat(chat);
          throw e;
        }
      }),
    startInterview: () => run("interview", async () => chat && apply(await api(`/nova/chats/${chat.id}/interview`, send("POST")))),
    stopInterview: () => run("sending", async () => chat && apply(await api(`/nova/chats/${chat.id}/interview/stop`, send("POST")))),
    savePrompt: (prompt: Omit<Prompt, "id"> & { id?: number }) =>
      run("", async () => {
        const { id, ...body } = prompt;
        await api(id ? `/nova/prompts/${id}` : "/nova/prompts", send(id ? "PUT" : "POST", body));
        await loadPrompts();
      }),
    deletePrompt: (id: number) =>
      run("", async () => {
        await api(`/nova/prompts/${id}`, { method: "DELETE" });
        await loadPrompts();
      }),
  };
}

export type Nova = ReturnType<typeof useNova>;

/** Fill {role} and {company} from the chat's job. */
export function fillPrompt(body: string, chat: Chat | null) {
  return body
    .replaceAll("{role}", chat?.context.job_title || "this role")
    .replaceAll("{company}", chat?.context.company || "the company");
}
