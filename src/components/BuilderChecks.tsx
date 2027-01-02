import { useState, type FormEvent } from "react";
import { Check, CircleDashed } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Modal, Tag } from "@/components/kit";
import { showDate, today } from "@/lib/dates";
import { BUILDER_CHECKS, BUILDER_DAYS, checksOf, type Check as Kind, type Checks } from "@/lib/works";

/** Says exactly what we did, and nothing when we did nothing */
export const CheckedTag = ({ checks, kinds = BUILDER_CHECKS }: { checks?: Checks; kinds?: Kind[] }) => {
  const c = checksOf(kinds, checks ?? {});
  return c.all ? <Tag tone="good">Checked by us, {c.total} of {c.total}</Tag> : c.done ? <Tag tone="warn">{c.done} of {c.total} checks done</Tag> : <Tag>Not checked by us</Tag>;
};

export const CheckList = ({ checks, kinds = BUILDER_CHECKS }: { checks: Checks; kinds?: Kind[] }) => (
  <ul className="grid gap-x-10 sm:grid-cols-2">
    {checksOf(kinds, checks).list.map((c) => (
      <li key={c.id} className="flex gap-4 border-b border-border py-4">
        <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${c.state === "done" ? "bg-[#dcefdf] text-[#14532d]" : "bg-muted text-muted-foreground"}`}>{c.state === "done" ? <Check className="h-5 w-5" aria-hidden /> : <CircleDashed className="h-5 w-5" aria-hidden />}</span>
        <div>
          <h3 className="font-semibold">{c.label}</h3>
          <p className="text-muted-foreground">{c.how}</p>
          <p className="mt-1 text-sm font-semibold">{c.state === "done" ? `Done ${showDate(c.on!)}` : c.state === "old" ? `Last done ${showDate(c.on!)}, more than ${BUILDER_DAYS} days ago` : "Not done"}</p>
        </div>
      </li>
    ))}
  </ul>
);

/** For us, to write down which checks are done */
export const ChecksDialog = ({ name, kinds, checks: old, onSave, onClose }: { name: string; kinds: Kind[]; checks: Checks; onSave: (checks: Checks) => Promise<boolean>; onClose: () => void }) => {
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? "").trim();
    const checks: Checks = {};
    for (const { id } of kinds) if (text(`${id}-on`)) checks[id] = { on: text(`${id}-on`), ref: text(`${id}-ref`) };
    setBusy(true);
    const saved = await onSave(checks);
    setBusy(false);
    if (!saved) return;
    toast("Checks saved.");
    onClose();
  };
  return (
    <Modal title={`Checks on ${name}`} note="Give the day only for a check you have really done. The days are public. The notes on where the proof is stay with you." onClose={onClose}>
      <form onSubmit={submit} className="space-y-6">
        {kinds.map((c) => (
          <fieldset key={c.id}>
            <legend className="font-semibold">{c.label}</legend>
            <p className="text-sm text-muted-foreground">{c.how}</p>
            <div className="mt-2 grid grid-cols-2 gap-4">
              <Field id={`${c.id}-on`} name={`${c.id}-on`} label="Day done" type="date" max={today()} defaultValue={old[c.id]?.on} aria-label={`${c.label}, day done`} />
              <Field id={`${c.id}-ref`} name={`${c.id}-ref`} label="Where the proof is" maxLength={120} defaultValue={old[c.id]?.ref} aria-label={`${c.label}, where the proof is`} />
            </div>
          </fieldset>
        ))}
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Save checks</Button></div>
      </form>
    </Modal>
  );
};
