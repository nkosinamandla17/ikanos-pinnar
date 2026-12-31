import type { ReactNode } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Row, Rows, Section, Tag, type Tone } from "@/components/kit";
import { showDate } from "@/lib/dates";
import { csv } from "@/lib/property";
import { STAGES, cash, entriesOf, funds, total, type ClientAccount, type Entry } from "@/lib/sales";

const STATUS: Record<Entry["status"], [Tone, string]> = {
  reported: ["warn", "Sent, not confirmed yet"], confirmed: ["good", "Received"],
  requested: ["warn", "Needs approval"], approved: ["neutral", "Approved, not paid yet"], declined: ["bad", "Declined"], paid: ["neutral", "Paid"],
};

export const Balance = ({ account, entries }: { account: ClientAccount; entries: Entry[] }) => {
  const f = funds(entriesOf(entries, account.id));
  const facts = [["Held now", cash(f.held)], ["Free to use", cash(f.free)], ["Paid in", cash(f.paidIn)], ["Spent", cash(f.paidOut)]];
  return (
    <>
      <dl className="grid grid-cols-2 gap-x-8 gap-y-6 lg:grid-cols-4">
        {facts.map(([label, value]) => <div key={label} className="flex flex-col-reverse justify-end"><dt className="text-muted-foreground">{label}</dt><dd className="font-display text-[clamp(1.6rem,3.2vw,2.5rem)] leading-tight tabular-nums">{value}</dd></div>)}
      </dl>
      {account.budget > 0 && (
        <div className="mt-6 max-w-xl">
          <p className="flex justify-between gap-4"><span>{cash(f.paidOut)} spent of a {cash(account.budget)} budget</span><span className="tabular-nums">{Math.round((f.paidOut / account.budget) * 100)}%</span></p>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-muted" aria-hidden><div className="h-full rounded-full bg-steel" style={{ width: `${Math.min(100, (f.paidOut / account.budget) * 100)}%` }} /></div>
        </div>
      )}
      {f.free < 0 && <p className="mt-4 font-semibold">Approved spending is more than the money held. {cash(-f.free)} more is needed.</p>}
    </>
  );
};

export const Stages = ({ account: { purpose, stage } }: { account: ClientAccount }) => (
  <ol className="grid gap-x-3 gap-y-3 sm:grid-cols-6">
    {STAGES[purpose].map((name, i) => (
      <li key={name} aria-current={i === stage ? "step" : undefined} className={`border-t-4 pt-2 ${i <= stage ? "border-secondary" : "border-border text-muted-foreground"} ${i === stage ? "font-bold" : ""}`}>
        {name}<span className="sr-only">{i < stage ? ", done" : i === stage ? ", now" : ""}</span>
      </li>
    ))}
  </ol>
);

export const Ledger = ({ account, entries, action }: { account: ClientAccount; entries: Entry[]; action: (e: Entry) => ReactNode }) => {
  const list = entriesOf(entries, account.id);
  const save = () => {
    const lines = [["Date", "Settled", "Description", "Details", "In (US$)", "Out (US$)", "Our fee, included (US$)", "Status"],
      ...list.map((e) => [e.date, e.settled ?? "", e.label, e.detail, e.kind === "in" ? e.amount : "", e.kind === "out" ? total(e) : "", e.fee || "", STATUS[e.status][1]])];
    const url = URL.createObjectURL(new Blob(["\ufeff", csv(lines)], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: `ikanos-pinnah-${account.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <Section title="Money in and out" action={list.length > 0 && <Button variant="outline" className="h-11" onClick={save}><Download /> Download for Excel</Button>}>
      <Rows>
        {list.map((e) => {
          const [tone, text] = STATUS[e.status];
          return (
            <Row key={e.id} className="md:grid-cols-[minmax(0,1fr)_auto_auto]">
              <div>
                <p><strong>{e.label}</strong>{e.detail && `, ${e.detail}`}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2"><Tag tone={tone}>{text}</Tag><span className="text-muted-foreground">{showDate(e.settled ?? e.date)}{!!e.fee && `. Includes our fee of ${cash(e.fee)}`}</span></p>
                {e.photo && <details className="mt-2"><summary className="cursor-pointer py-3 lg:py-1.5 underline underline-offset-4">See the photo or receipt</summary><img src={e.photo.src} alt={`For ${e.label}`} className="mt-2 max-h-96 rounded-xl" /></details>}
              </div>
              <p className={`text-xl font-semibold tabular-nums ${e.status === "declined" ? "line-through" : ""}`}>{e.kind === "in" ? "+" : "−"}{cash(total(e))}</p>
              <div className="flex gap-2 md:min-w-48 md:justify-end">{action(e)}</div>
            </Row>
          );
        })}
        {!list.length && <Row>No money in or out yet.</Row>}
      </Rows>
    </Section>
  );
};
