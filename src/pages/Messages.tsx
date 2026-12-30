import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import Thread from "@/components/Thread";
import { PageHead, Tag } from "@/components/kit";
import { useArrival } from "@/hooks/use-arrival";
import { usePortfolio } from "@/hooks/use-portfolio";
import { newId, leaseFor, threadOf, unanswered } from "@/lib/property";

const Messages = () => {
  const { data, add } = usePortfolio();
  const waiting = unanswered(data).map((l) => l.id);
  const leases = data.units.flatMap((u) => leaseFor(data, u.id) ?? []).sort((a, b) => Number(waiting.includes(b.id)) - Number(waiting.includes(a.id)));
  const [chosen, setChosen] = useState<string | null>(null);
  useArrival((sent) => { const about = leases.find((l) => l.tenant === sent.find); if (about) setChosen(about.id); });
  const lease = leases.find((l) => l.id === chosen) ?? leases[0];
  return (
    <>
      <div className={chosen ? "max-lg:hidden" : ""}><PageHead title="Messages">{waiting.length ? `${waiting.length} ${waiting.length === 1 ? "tenant is" : "tenants are"} waiting for a reply.` : "Nobody is waiting for a reply."}</PageHead></div>
      <div className="wrap grid gap-6 pb-14 lg:grid-cols-[22rem_minmax(0,1fr)]">
        {!lease ? <p className="text-lg">Add a tenant to a home to start a conversation.</p> : (
          <>
            <ul className={`space-y-2 ${chosen ? "max-lg:hidden" : ""}`}>
              {leases.map((l) => (
                <li key={l.id}>
                  <button type="button" aria-pressed={l.id === lease.id} onClick={() => setChosen(l.id)} className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-4 py-2 text-left hover:bg-card aria-pressed:bg-card">
                    <span><span className="block font-semibold">{l.tenant}</span><span className="text-sm text-muted-foreground">{data.units.find((u) => u.id === l.unitId)?.name}</span></span>
                    {waiting.includes(l.id) && <Tag tone="warn">Reply</Tag>}
                  </button>
                </li>
              ))}
            </ul>
            <div className={chosen ? "" : "max-lg:hidden"}>
              <h2 className="mb-3 font-display text-2xl leading-none lg:hidden">{lease.tenant}</h2>
              <Thread key={lease.id} me="manager" to={lease.tenant} tall messages={threadOf(data, lease.id)} onSend={(body) => add("messages", { id: newId("m"), leaseId: lease.id, sender: "manager", body, sent: new Date().toISOString() })} />
              {chosen && <div className="dock lg:hidden"><Button variant="outline" onClick={() => setChosen(null)}><ArrowLeft /> All messages</Button></div>}
            </div>
          </>
        )}
      </div>
    </>
  );
};

export default Messages;
