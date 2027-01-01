import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Check, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CheckedTag } from "@/components/BuilderChecks";
import MoneyHolder from "@/components/MoneyHolder";
import ShareHouse from "@/components/ShareHouse";
import SiteDiary from "@/components/SiteDiary";
import StageList from "@/components/StageList";
import { Modal, Section } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { showDate } from "@/lib/dates";
import { cash, type ClientAccount } from "@/lib/sales";
import { stageOf, stagesOf, type Milestone, type Stage } from "@/lib/works";

const link = "inline-flex min-h-12 items-center underline underline-offset-4 lg:min-h-0";

const ObjectDialog = ({ stage, until, onClose }: { stage: Milestone; until: string; onClose: () => void }) => {
  const { objectTo } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get("reason")).trim();
    setBusy(true);
    const sent = await objectTo(stage.id, reason);
    setBusy(false);
    if (!sent) return;
    toast("Sent. No money for this stage moves while your objection is open.");
    onClose();
  };
  return (
    <Modal title={`Object to ${stage.name.toLowerCase()}`} note={`You can do this until ${showDate(until)}. We hold the money for this stage and send a different inspector.`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5"><Label htmlFor="reason">What is wrong?</Label><Textarea id="reason" name="reason" required maxLength={1000} className="min-h-28 bg-card text-base" placeholder="The window in the second bedroom is on the wrong wall." /></div>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Send objection</Button></div>
      </form>
    </Modal>
  );
};

/** The building work of one client: who builds, every stage they agreed to, and what happened on the site */
const ClientBuild = ({ account }: { account: ClientAccount }) => {
  const { home, agree, answerObjection } = usePortfolio();
  const [objecting, setObjecting] = useState<{ m: Milestone; until: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(false);
  const builder = home.builders.find((b) => b.id === account.builder);
  const run = async (work: () => Promise<boolean>, done: string) => { setBusy(true); if (await work()) toast(done); setBusy(false); };
  const waiting = stagesOf(home, account.id).filter((m) => stageOf(m, home).state === "proposed");

  const actions = (m: Milestone, s: Stage) => (
    <>
      {s.state === "proposed" && <Button disabled={busy} aria-label={`Agree to this stage: ${m.name}, ${cash(m.budget)}`} onClick={() => run(() => agree(m), `You agreed to ${m.name.toLowerCase()}.`)}><Check /> Agree to this stage</Button>}
      {s.objectUntil && <Button variant="outline" aria-label={`I don't agree with the inspection of ${m.name}`} onClick={() => setObjecting({ m, until: s.objectUntil! })}>I don't agree with the inspection</Button>}
      {s.objection && <Button disabled={busy} onClick={() => run(() => answerObjection(s.objection!.id, "settled"), "Objection closed.")}>It's settled, close my objection</Button>}
      {s.objection?.status === "open" && s.lookedAgain && <Button variant="outline" disabled={busy} onClick={() => run(() => answerObjection(s.objection!.id, "mediation"), "Sent. The money stays where it is while you and the builder choose a mediator.")}>Ask for a mediator</Button>}
      {s.objectUntil && <p className="flex !h-auto items-center text-muted-foreground">You can object until {showDate(s.objectUntil)}.</p>}
    </>
  );

  return (
    <>
      <Section title="The stages of your build" note={<>You pay for finished stages, after someone who isn't the builder has inspected them. <Link to="/build" className={link}>How this protects you</Link></>}>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-card px-5 py-4">
          <p className="flex flex-wrap items-center gap-2"><span className="text-muted-foreground">Builder:</span> <strong>{builder?.name ?? "not chosen yet"}</strong> {builder && <CheckedTag checks={builder.checks} />} {builder?.listed && <Link to={`/directory/${builder.id}`} className={link}>See what was checked</Link>}</p>
          {account.house && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" className="h-11" onClick={() => setSharing(true)}>Send the house to family</Button>
              <Button asChild variant="outline" className="h-11"><Link to={`/stand#${account.house}`}><Smartphone /> See it on the stand</Link></Button>
            </div>
          )}
        </div>
        {waiting.length > 0 && <p className="mb-4 rounded-xl bg-[#fde9c4] px-4 py-3 text-[#6b3d00]">{waiting.length === 1 ? `Read ${waiting[0].name.toLowerCase()} below and agree to it.` : `${waiting.length} stages below need your yes.`} If something isn't right, tell us before you agree and we'll change it.</p>}
        <StageList account={account} works={home} actions={actions} />
      </Section>
      <SiteDiary account={account} works={home} />
      <Section title="Who holds your money"><MoneyHolder /></Section>
      {objecting && <ObjectDialog stage={objecting.m} until={objecting.until} onClose={() => setObjecting(null)} />}
      {sharing && <ShareHouse code={account.house!} onClose={() => setSharing(false)} />}
    </>
  );
};

export default ClientBuild;
