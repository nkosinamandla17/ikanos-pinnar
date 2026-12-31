import { useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Code from "@/components/Code";
import { Field, Modal, PageHead, Section, Tag } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { addDays, addMonths, showDate, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { ONBOARDING, leaseFor, newId, screen, type Application, type Step } from "@/lib/property";

const SignDialog = ({ app, rent, unitName, onClose }: { app: Application; rent: number; unitName: string; onClose: () => void }) => {
  const { update } = usePortfolio();
  const [name, setName] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!await update("applications", app.id, { signature: { name: name.trim(), on: today() } })) return;
    toast("Lease signed.");
    onClose();
  };
  return (
    <Modal title="Sign the lease" note={`${unitName}, ${money(rent)} a month for 12 months.`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field id="signature" label={`${app.name} types their full name to sign`} required pattern=".*\S.*" maxLength={80} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        {name.trim() && <p className="border-b-2 border-foreground pb-1 font-serif text-3xl italic">{name}</p>}
        <p className="text-muted-foreground">This records the name and date. It isn't an e-signature service, so also sign a real lease.</p>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11">Sign</Button></div>
      </form>
    </Modal>
  );
};

const Applications = () => {
  const { data, add, update } = usePortfolio();
  const [signing, setSigning] = useState<Application | null>(null);
  const navigate = useNavigate();
  const unitOf = (a: Application) => data.units.find((u) => u.id === a.unitId);
  const rentOf = (a: Application) => unitOf(a)?.rent ?? 0;
  const waiting = data.applications.filter((a) => a.status === "new");
  const approved = data.applications.filter((a) => a.status === "approved");
  const closed = data.applications.filter((a) => a.status === "declined" || a.status === "moved-in");

  const decide = async (a: Application, status: "approved" | "declined") => {
    if (!await update("applications", a.id, { status })) return;
    toast(`${a.name} ${status}.`, { action: { label: "Undo", onClick: () => update("applications", a.id, { status: "new" }) } });
  };
  const toggle = (a: Application, step: Step) => update("applications", a.id, { done: a.done.includes(step) ? a.done.filter((s) => s !== step) : [...a.done, step] });
  const moveIn = async (a: Application) => {
    const start = today();
    const id = newId("l");
    if (!await add("leases", { id, unitId: a.unitId, tenant: a.name, email: a.email, offer: null, terms: [{ start, end: addDays(addMonths(start, 12), -1), rent: rentOf(a) }] })) return;
    if (!await update("applications", a.id, { status: "moved-in" })) return;
    toast(`${a.name} has moved in. The lease and first rent charge are set up.`, { duration: 12000, action: { label: "Invite them", onClick: () => navigate("/units", { state: { find: unitOf(a)?.code, invite: id } }) } });
  };

  return (
    <>
      <PageHead title={waiting.length ? `${waiting.length} ${waiting.length === 1 ? "person wants" : "people want"} to rent` : "Nobody is waiting for an answer"}>
        The score out of 100 comes from their income, credit and rent history. It's only a guide: you decide.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <Section title="To decide">
          {!waiting.length && <p className="text-muted-foreground">No applications waiting. People can apply from the tour of any home you advertise.</p>}
          <ul className="grid gap-6 lg:grid-cols-2">
            {waiting.map((a) => {
              const s = screen(a, rentOf(a));
              return (
                <li key={a.id} className="flex flex-col rounded-3xl bg-card p-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-display text-2xl leading-tight">{a.name}</h3>
                      <p className="text-muted-foreground">{unitOf(a)?.name} <Code>{unitOf(a)?.code}</Code>, {money(rentOf(a))} a month. Applied {showDate(a.created)}</p>
                    </div>
                    <p className="text-right"><span className="font-display text-4xl leading-none tabular-nums">{s.score}</span><span className="text-muted-foreground"> / 100</span></p>
                  </div>
                  <p className="mt-3"><Tag tone={s.score >= 75 ? "good" : s.score >= 55 ? "warn" : "bad"}>{s.label}</Tag></p>
                  <ul className="mb-5 mt-3">
                    {s.factors.map((f) => <li key={f.label} className="flex justify-between gap-4 border-b border-border py-1.5"><span>{f.label}</span><span className="shrink-0 tabular-nums">{f.points} of {f.max}</span></li>)}
                  </ul>
                  <div className="mt-auto flex gap-2">
                    <Button variant="outline" className="h-11 flex-1" onClick={() => decide(a, "declined")}>Decline</Button>
                    <Button className="h-11 flex-1" onClick={() => decide(a, "approved")}>Approve</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
        <Section title="Moving in" note="Every step has to be done before the lease starts.">
          {!approved.length && <p className="text-muted-foreground">Nobody is moving in at the moment.</p>}
          <ul className="grid gap-6 lg:grid-cols-2">
            {approved.map((a) => {
              const taken = !!leaseFor(data, a.unitId);
              const ready = a.done.length === ONBOARDING.length && !!a.signature;
              return (
                <li key={a.id} className="flex flex-col rounded-3xl bg-card p-6">
                  <h3 className="font-display text-2xl leading-tight">{a.name}</h3>
                  <p className="text-muted-foreground">{unitOf(a)?.name} <Code>{unitOf(a)?.code}</Code>, {money(rentOf(a))} a month</p>
                  <ul className="mb-5 mt-3">
                    {ONBOARDING.map(([step, label]) => (
                      <li key={step} className="border-b border-border">
                        <label className="flex min-h-12 cursor-pointer lg:min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-secondary" checked={a.done.includes(step)} onChange={() => toggle(a, step)} />{label}</label>
                      </li>
                    ))}
                    <li className="flex min-h-12 items-center justify-between gap-3">
                      {a.signature ? <span className="flex items-center gap-3"><Check className="h-5 w-5" aria-hidden />Lease signed by {a.signature.name}, {showDate(a.signature.on)}</span> : <><span>Lease not signed</span><Button variant="outline" className="h-10" onClick={() => setSigning(a)}>Sign lease</Button></>}
                    </li>
                  </ul>
                  <Button className="mt-auto h-11" disabled={!ready || taken} onClick={() => moveIn(a)}>Move in today</Button>
                  {taken && <p className="mt-2 text-sm">{unitOf(a)?.name} already has a tenant.</p>}
                </li>
              );
            })}
          </ul>
        </Section>
        {closed.length > 0 && (
          <Section title="Closed">
            <ul className="border-t border-border">{closed.map((a) => <li key={a.id} className="flex justify-between gap-4 border-b border-border py-2.5"><span>{a.name}, {unitOf(a)?.name}</span><Tag tone={a.status === "moved-in" ? "good" : "neutral"}>{a.status === "moved-in" ? "Moved in" : "Declined"}</Tag></li>)}</ul>
          </Section>
        )}
      </div>
      {signing && <SignDialog app={signing} rent={rentOf(signing)} unitName={unitOf(signing)?.name ?? "Home"} onClose={() => setSigning(null)} />}
    </>
  );
};

export default Applications;
