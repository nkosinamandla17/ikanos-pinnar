import type { ReactNode } from "react";
import { Check, Minus, X } from "lucide-react";
import { Rows, Tag } from "@/components/kit";
import { Pictures } from "@/components/Picture";
import { showDate } from "@/lib/dates";
import { cash, type ClientAccount } from "@/lib/sales";
import { PARTS, RESULTS, STATES, stageOf, stagesOf, type Inspection, type Milestone, type Part, type Stage, type StageState, type Works } from "@/lib/works";

const MATCH = { yes: ["matches the plan", Check], no: ["doesn't match the plan", X], skipped: ["not checked", Minus] } as const;
const DONE: StageState[] = ["passed", "asked", "approved", "paid"];

/** What the inspector found */
export const InspectionNote = ({ i, name }: { i: Inspection; name: string }) => (
  <div className="space-y-2">
    <p><strong>{RESULTS[i.result!]}</strong> on {showDate(i.day)}, by {i.inspector}{i.papers && `, ${i.papers}`}.{i.second && " This was the second inspection."}</p>
    <ul className="space-y-1">
      {(Object.keys(PARTS) as Part[]).filter((p) => i.compared[p]).map((p) => {
        const [text, Icon] = MATCH[i.compared[p]!];
        return <li key={p} className="flex items-center gap-2"><Icon className="h-4 w-4 shrink-0" aria-hidden />{PARTS[p]}: {text}</li>;
      })}
    </ul>
    {i.measured && <p className="whitespace-pre-line"><span className="font-semibold">Measured:</span> {i.measured}</p>}
    {i.notes && <p className="whitespace-pre-line"><span className="font-semibold">{i.result === "pass" ? "Notes:" : "To put right:"}</span> {i.notes}</p>}
    <Pictures ids={i.photos} alt={`Inspection of ${name.toLowerCase()}`} />
  </div>
);

const more = "cursor-pointer py-3 underline underline-offset-4 lg:py-1.5";

/** The stages of a build, in order. `actions` adds the buttons that fit the person who is looking. */
const StageList = ({ account, works, staff = false, actions }: { account: ClientAccount; works: Works; staff?: boolean; actions: (m: Milestone, s: Stage) => ReactNode }) => {
  const list = stagesOf(works, account.id).map((m) => ({ m, s: stageOf(m, works) }));
  // The first stage that isn't done yet is the one being worked on
  const now = list.findIndex(({ s }) => !DONE.includes(s.state));
  const paid = list.reduce((sum, { s }) => sum + s.paid, 0);
  const budget = list.reduce((sum, { m }) => sum + m.budget, 0);
  return (
    <>
      <p className="mb-4 max-w-[70ch] text-muted-foreground">
        {list.filter(({ s }) => DONE.includes(s.state)).length} of {list.length} stages have passed their inspection. {cash(paid)} of {cash(budget)} is paid for them.
      </p>
      <Rows>
        {list.map(({ m, s }, i) => {
          const later = s.state === "building" && i > now;
          const word = STATES[s.state];
          return (
            <li key={m.id} className="grid gap-x-6 gap-y-3 border-b border-border py-6 last:border-b-0 sm:grid-cols-[2.5rem_minmax(0,1fr)]">
              <p aria-hidden className={`hidden font-display text-4xl leading-none sm:block ${DONE.includes(s.state) ? "text-steel" : "text-muted-foreground"}`}>{i + 1}</p>
              <div className="min-w-0">
                <h3 className="font-display text-2xl leading-tight"><span className="sm:sr-only">{i + 1}. </span>{m.name}</h3>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Tag tone={later ? "neutral" : word.tone}>{later ? "Agreed, comes later" : word[staff ? "staff" : "client"]}</Tag>
                  <span className="text-muted-foreground">{cash(m.budget)}, due {showDate(m.due)}</span>
                  {s.late && <Tag tone="bad">Late</Tag>}
                </p>
                {s.state === "proposed" ? (
                  <dl className="mt-3 max-w-[70ch] space-y-2">
                    <div><dt className="font-semibold">What will be finished</dt><dd>{m.deliverable}</dd></div>
                    <div><dt className="font-semibold">What we have to show before it is paid</dt><dd>{m.evidence}</dd></div>
                  </dl>
                ) : (
                  <details className="mt-1 max-w-[70ch]">
                    <summary className={more}>What was agreed</summary>
                    <p className="mt-1">{m.deliverable}</p>
                    <p className="mt-2"><span className="font-semibold">To show before it is paid:</span> {m.evidence}</p>
                    <p className="mt-2 text-muted-foreground">Agreed on {showDate(m.agreed!)}.</p>
                  </details>
                )}
                {s.booked && <p className="mt-2">{s.booked.second ? "Second inspection" : "Inspection"} booked for <strong>{showDate(s.booked.day)}</strong>, by {s.booked.inspector}{s.booked.papers && `, ${s.booked.papers}`}.</p>}
                {s.past.length > 0 && (
                  <details className="max-w-[70ch]" open={s.state === "fixing"}>
                    <summary className={more}>{s.past.length > 1 ? `See the ${s.past.length} inspections` : "See the inspection"}</summary>
                    <div className="mt-2 space-y-6">{s.past.map((x) => <InspectionNote key={x.id} i={x} name={m.name} />)}</div>
                  </details>
                )}
                {s.objection && (
                  <div className="mt-3 max-w-[70ch] space-y-2 rounded-xl bg-[#fbdcd8] px-4 py-3 text-[#6b150d]">
                    <p><strong>{staff ? `${account.client} objected` : "You objected"} on {showDate(s.objection.day)}:</strong> {s.objection.reason}</p>
                    <p>{s.objection.status === "mediation" ? `${staff ? "They" : "You"} asked for a mediator.` : s.lookedAgain ? "The second inspection is done." : s.booked ? "A second inspection is booked." : staff ? "Book a second inspection, by someone else." : "We are sending a different inspector."} No money for this stage moves until {staff ? "they close" : "you close"} the objection.</p>
                  </div>
                )}
                {s.objections.filter((o) => o.status === "settled").map((o) => (
                  <p key={o.id} className="mt-2 max-w-[70ch] text-muted-foreground">Objection of {showDate(o.day)}, settled on {showDate(o.settled!)}: {o.reason} {o.outcome}</p>
                ))}
                <div className="mt-4 flex flex-wrap gap-2 empty:hidden [&>*]:h-11">{actions(m, s)}</div>
              </div>
            </li>
          );
        })}
      </Rows>
    </>
  );
};

export default StageList;
