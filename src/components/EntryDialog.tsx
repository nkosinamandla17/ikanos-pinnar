import { useState, type ChangeEvent, type FormEvent } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { readPhoto } from "@/components/TicketDialog";
import { Field, Modal, SelectField } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { percentOf, share } from "@/lib/commission";
import { today } from "@/lib/dates";
import { newId, type Photo } from "@/lib/property";
import { cash, total, type ClientAccount, type Entry } from "@/lib/sales";
import { stageOf, stagesOf } from "@/lib/works";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Money in, or a request to spend. `stage` is a finished stage of the build that it pays for. */
const EntryDialog = ({ account, kind, stage = "", onClose }: { account: ClientAccount; kind: Entry["kind"]; stage?: string; onClose: () => void }) => {
  const { data, add } = usePortfolio();
  const percent = percentOf(data, "account");
  const stages = kind === "out" ? stagesOf(data, account.id).map((m) => ({ m, s: stageOf(m, data) })) : [];
  const ready = stages.filter(({ s }) => s.open && s.left > 0);
  const [chosen, setChosen] = useState(ready.some(({ m }) => m.id === stage) ? stage : "");
  const pays = ready.find(({ m }) => m.id === chosen);
  const builder = data.builders.find((b) => b.id === account.builder)?.name ?? "";
  const [amount, setAmount] = useState(pays ? String(pays.s.left) : "");
  const choose = (id: string) => { setChosen(id); const next = ready.find(({ m }) => m.id === id); if (next) setAmount(String(next.s.left)); };
  const [ownFee, setOwnFee] = useState<string | null>(null); // until someone types one, the usual share
  const fee = kind === "out" ? ownFee ?? String(share(Number(amount), percent)) : "0";
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setPhoto({ src: await readPhoto(file), pin: null });
    } catch {
      toast.error("That file couldn't be read as a photo. Try a JPG or PNG.");
    }
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const date = kind === "in" ? text(f, "date") : today();
    setBusy(true);
    const saved = await add("entries", {
      id: newId("n"), accountId: account.id, kind, label: text(f, "label"), detail: text(f, "detail"), amount: Number(amount), fee: Number(fee), date,
      status: kind === "in" ? "confirmed" : "requested", settled: kind === "in" ? date : null, photo, milestoneId: chosen || null,
    });
    setBusy(false);
    if (!saved) return;
    toast(kind === "in" ? "Money recorded." : `Request ready for ${account.client} to approve.`);
    onClose();
  };
  return (
    <Modal title={kind === "in" ? "Record money received" : "Ask to spend"} note={kind === "in" ? "Only record money you can see in the trust account. A recorded line can't be changed or deleted." : `${account.client} has to approve this before it can be paid.`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {stages.length > 0 && (
          <div>
            <SelectField id="pays" label="Which finished stage does it pay for?" value={chosen} onChange={choose}>
              <option value="">None, something else</option>
              {ready.map(({ m, s }) => <option key={m.id} value={m.id}>{m.name}, {cash(s.left)} left</option>)}
            </SelectField>
            <p className="mt-1.5 text-sm text-muted-foreground">{pays ? "It passed its inspection, so its money can be asked for." : `Only stages that passed their inspection are in the list. ${account.client} is told that this isn't for a finished stage.`}</p>
          </div>
        )}
        <Field key={chosen} defaultValue={pays?.m.name} id="label" name="label" label={kind === "in" ? "What is it?" : "What is it for?"} placeholder={kind === "in" ? "Deposit, or rent collected" : ""} required pattern=".*\S.*" maxLength={100} />
        <Field key={`to-${chosen}`} defaultValue={pays ? builder : ""} id="detail" name="detail" label={kind === "in" ? "Bank reference" : "Who will be paid?"} required pattern=".*\S.*" maxLength={120} />
        <div className="grid grid-cols-2 gap-4">
          <Field id="amount" name="amount" label="Amount (US$)" type="number" min={0.01} max={pays ? pays.s.left : 10000000} step={0.01} required value={amount} onChange={(e) => setAmount(e.target.value)} />
          {kind === "out" && <Field id="fee" name="fee" label="Our fee (US$)" type="number" min={0} max={Number(amount) || 0} step={0.01} required value={fee} onChange={(e) => setOwnFee(e.target.value)} />}
          {kind === "in" && <Field id="date" name="date" label="Date received" type="date" max={today()} defaultValue={today()} required />}
        </div>
        {kind === "out" && <p className="text-muted-foreground">{account.client} is asked for {cash(total({ amount: Number(amount), fee: Number(fee) }))} in all. The fee is {percent}% unless you change it. Put 0 for council charges, lawyers and our own fees.</p>}
        {photo
          ? <div className="space-y-2"><img src={photo.src} alt="Chosen file" className="max-h-60 rounded-xl" /><Button type="button" variant="outline" className="h-11" onClick={() => setPhoto(null)}>Remove photo</Button></div>
          : <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-4 text-sm font-medium hover:bg-accent has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2"><Camera className="h-4 w-4" aria-hidden /> {kind === "in" ? "Add a photo of the slip (optional)" : "Add a photo of the quote or the work (optional)"}<input type="file" accept="image/*" className="sr-only" onChange={pick} /></label>}
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>{kind === "in" ? "Record money" : "Send for approval"}</Button></div>
      </form>
    </Modal>
  );
};

export default EntryDialog;
