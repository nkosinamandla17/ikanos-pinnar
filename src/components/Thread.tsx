import { useEffect, useRef, useState, type FormEvent } from "react";
import { SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Message } from "@/lib/property";

interface ThreadProps { messages: Message[]; me: Message["sender"]; to: string; /** Fills a phone's screen */ tall?: boolean; /** The beginning of a message, to finish */ start?: string; onSend: (body: string) => Promise<boolean> }

const Thread = ({ messages, me, to, tall, start = "", onSend }: ThreadProps) => {
  const [text, setText] = useState(start);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [messages.length]);

  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    if (await onSend(text.trim())) setText("");
    setBusy(false);
  };
  return (
    <div className={`flex h-[26rem] flex-col rounded-3xl bg-card p-5 ${tall ? "max-lg:h-[calc(100svh-7.5rem-var(--tabs)-var(--dock))] max-lg:min-h-60" : ""}`}>
      <ul ref={list} className="flex-1 space-y-3 overflow-y-auto" aria-live="polite" tabIndex={0} aria-label={`Messages with ${to}`}>
        {messages.map((m) => (
          <li key={m.id} className={`w-fit max-w-[85%] ${m.sender === me ? "ml-auto" : ""}`}>
            <p className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 ${m.sender === me ? "bg-secondary text-secondary-foreground" : "bg-muted"}`}>{m.body}</p>
            <p className={`mt-1 px-1 text-xs text-muted-foreground ${m.sender === me ? "text-right" : ""}`}>{new Date(m.sent).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
          </li>
        ))}
        {!messages.length && <li className="text-muted-foreground">No messages yet.</li>}
      </ul>
      {/* The send button leaves the focus in the box. Otherwise a phone's keyboard closes and the button moves before the tap lands. */}
      <form onSubmit={send} className="mt-4 flex gap-2">
        <Input className="h-11 text-base" aria-label={`Message to ${to}`} placeholder={`Write to ${to}`} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
        <Button className="h-11 w-11 shrink-0 px-0" aria-label="Send message" onMouseDown={(e) => e.preventDefault()} disabled={busy}><SendHorizontal /></Button>
      </form>
    </div>
  );
};

export default Thread;
