import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import EntryDialog from "@/components/EntryDialog";
import LiveStatus from "@/components/LiveStatus";
import SiteDiary from "@/components/SiteDiary";
import StageList from "@/components/StageList";
import { BookDialog, DiaryDialog, ResultDialog, StageDialog } from "@/components/WorkDialogs";
import { Field, Modal, PageHead, Section, SelectField, Tag } from "@/components/kit";
import { useArrival } from "@/hooks/use-arrival";
import { usePortfolio } from "@/hooks/use-portfolio";
import { today } from "@/lib/dates";
import { newId } from "@/lib/property";
import { readHouse } from "@/lib/share-house";
import { cash, type ClientAccount } from "@/lib/sales";
import { usualStages } from "@/lib/usual-stages";
import { builderChecks, stagesOf, type Milestone, type Stage } from "@/lib/works";

/** Who builds it, and the plan it is compared with */
const DetailsDialog = ({ account, onClose }: { account: ClientAccount; onClose: () => void }) => {
  const { data, update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [builder, setBuilder] = useState(account.builder ?? "");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const link = String(new FormData(e.currentTarget).get("house") ?? "").trim();
    const house = link.split("#").pop()!;
    if (link && !readHouse(house)) return void toast.error("That isn't a complete link to a house. Copy it again from Send this house.");
    setBusy(true);
    const saved = await update("accounts", account.id, { builder: builder || null, house });
    setBusy(false);
    if (!saved) return;
    toast("Saved.");
    onClose();
  };
  return (
    <Modal title="Builder and plan" note={`If you change the builder, ${account.client} has to agree again to the stages that aren't finished.`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <SelectField id="builder" label="Builder" value={builder} onChange={setBuilder}>
          <option value="">Not chosen yet</option>
          {data.builders.map((b) => <option key={b.id} value={b.id}>{b.name}, {builderChecks(b.checks).done} of 5 checks done</option>)}
        </SelectField>
        <p className="text-muted-foreground">Someone missing? Add them on the <Link to="/builders" className="inline-block underline underline-offset-4 max-lg:py-2">Builders page</Link>.</p>
        <Field id="house" name="house" label="Link to the house" defaultValue={account.house ? `${location.origin}/stand#${account.house}` : ""} placeholder="https://" aria-describedby="house-note" />
        <p id="house-note" className="text-muted-foreground">Make the house in the planner or from its floor plan, press Send this house, and paste the link here. The inspector and {account.client} can then see it at full size on the stand.</p>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Save</Button></div>
      </form>
    </Modal>
  );
};

type Open = { what: "stage" | "book" | "result" | "money"; m?: Milestone; s?: Stage } | "diary" | "details" | null;

const Builds = () => {
  const { data, add, update, remove } = usePortfolio();
  const [chosen, setChosen] = useState("");
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const accounts = data.accounts.filter((a) => a.status === "open" && a.purpose === "build");
  useArrival((sent) => { const about = accounts.find((a) => a.client === sent.find); if (about) setChosen(about.id); });
  const account = accounts.find((a) => a.id === chosen) ?? accounts[0];
  const run = async (work: () => Promise<boolean>, done: string) => { setBusy(true); if (await work()) toast(done); setBusy(false); };
  const close = () => setOpen(null);
  const builder = data.builders.find((b) => b.id === account?.builder);
  const checks = builder && builderChecks(builder.checks);
  const stages = account ? stagesOf(data, account.id) : [];

  const actions = (m: Milestone, s: Stage) => (
    <>
      {["building", "fixing"].includes(s.state) && <Button variant="secondary" disabled={busy} onClick={() => run(() => update("milestones", m.id, { ready: today() }), "Marked as finished. Now book an inspection.")}>The builder says it's finished</Button>}
      {(s.state === "ready" || (s.state === "objection" && !s.booked && !s.lookedAgain)) && <Button variant="secondary" onClick={() => setOpen({ what: "book", m, s })}>{s.objection ? "Book a second inspection" : "Book an inspection"}</Button>}
      {s.booked && m.agreed && <Button variant="secondary" onClick={() => setOpen({ what: "result", m, s })}>Record the result</Button>}
      {s.booked && <Button variant="outline" disabled={busy} onClick={() => run(() => remove("inspections", s.booked!.id), "Booking cancelled.")}>Cancel the booking</Button>}
      {s.open && s.left > 0 && <Button variant="secondary" onClick={() => setOpen({ what: "money", m })}>Ask for the money</Button>}
      {!s.fixed && !s.booked && <Button variant="outline" aria-label={`Change ${m.name}`} onClick={() => setOpen({ what: "stage", m })}><Pencil /> Change</Button>}
      {!m.agreed && !s.past.length && !s.booked && <Button variant="outline" disabled={busy} aria-label={`Remove ${m.name}`} onClick={() => run(() => remove("milestones", m.id), `${m.name} removed.`)}><Trash2 /> Remove</Button>}
    </>
  );

  return (
    <>
      <PageHead title="Building work" action={account && <Button size="lg" onClick={() => setOpen("diary")}><Plus /> Write in the diary</Button>}>
        The client agrees to each stage. When the builder has finished one, send an inspector. Only then can you ask for its money.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <LiveStatus />
        {account ? (
          <>
            <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
              <SelectField id="account" label="Client" className="max-w-md" value={account.id} onChange={setChosen}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.client}: {a.title}</option>)}</SelectField>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-card px-5 py-4">
                <div>
                  <p><span className="text-muted-foreground">Builder:</span> <strong>{builder?.name ?? "not chosen yet"}</strong> {checks && <Tag tone={checks.all ? "good" : "warn"}>{checks.done} of {checks.total} checks done</Tag>}</p>
                  <p>{account.house ? <Link to={`/stand#${account.house}`} className="inline-flex min-h-12 items-center underline underline-offset-4 lg:min-h-0">See the house on the stand</Link> : <span className="text-muted-foreground">No plan added yet</span>}</p>
                </div>
                <Button variant="outline" className="h-11" onClick={() => setOpen("details")}>Change</Button>
              </div>
            </div>
            <Section title={`${account.title}, ${account.place}`} action={stages.length > 0 && <Button variant="outline" className="h-11" onClick={() => setOpen({ what: "stage" })}>Add a stage</Button>}>
              {stages.length > 0 ? <StageList account={account} works={data} staff actions={actions} /> : (
                <div className="rounded-3xl bg-card p-6">
                  <p className="max-w-[62ch] text-lg">No stages yet. Start with the six usual ones, from the foundation to the handover. The {cash(account.budget)} budget is shared out the way a house of this kind usually costs. Then change what is different.</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button className="h-11" disabled={busy || account.budget <= 0} onClick={() => run(() => add("milestones", usualStages(account, today(), () => newId("s"))), `Six stages added. ${account.client} has to agree to each one.`)}>Add the usual stages</Button>
                    <Button variant="outline" className="h-11" onClick={() => setOpen({ what: "stage" })}>Add one myself</Button>
                  </div>
                </div>
              )}
            </Section>
            <SiteDiary account={account} works={data} to={account.email} />
          </>
        ) : <p className="rounded-3xl bg-card p-6 text-lg">Nobody is building yet. Open an account for a client under <Link to="/funds" className="inline-block underline underline-offset-4 max-lg:py-2">Clients' money</Link>.</p>}
      </div>
      {account && open === "diary" && <DiaryDialog account={account} onClose={close} />}
      {account && open === "details" && <DetailsDialog account={account} onClose={close} />}
      {account && open && typeof open === "object" && (
        open.what === "stage" ? <StageDialog account={account} stage={open.m} onClose={close} />
          : open.what === "book" ? <BookDialog account={account} stage={open.m!} second={!!open.s!.objection} before={open.s!.latest?.inspector} onClose={close} />
            : open.what === "result" ? <ResultDialog account={account} stage={open.m!} inspection={open.s!.booked!} onClose={close} />
              : <EntryDialog account={account} kind="out" stage={open.m!.id} onClose={close} />
      )}
    </>
  );
};

export default Builds;
