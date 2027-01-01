import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CheckedTag } from "@/components/BuilderChecks";
import LiveStatus from "@/components/LiveStatus";
import { Field, Modal, PageHead, Row, Rows, Section, SelectField } from "@/components/kit";
import { PROVIDERS } from "@/data/providers";
import { usePortfolio } from "@/hooks/use-portfolio";
import { today } from "@/lib/dates";
import { BUILDER_CHECKS, type Builder, type BuilderChecks } from "@/lib/works";

const KNOWN = PROVIDERS.filter((p) => p.category === "builder");
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const idOf = (name: string, taken: string[]) => {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 34) || "builder";
  let id = base;
  for (let i = 2; taken.includes(id); i++) id = `${base}-${i}`;
  return id;
};

const BuilderDialog = ({ builder, onClose }: { builder?: Builder; onClose: () => void }) => {
  const { data, add, update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const [known, setKnown] = useState("");
  const [listed, setListed] = useState(builder?.listed ?? true);
  const free = KNOWN.filter((p) => !data.builders.some((b) => b.id === p.id));
  const from = free.find((p) => p.id === known);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const row = { name: text(f, "name"), town: text(f, "town"), about: text(f, "about"), phone: text(f, "phone"), works: text(f, "works").split("\n").map((w) => w.trim()).filter(Boolean).slice(0, 12), listed };
    setBusy(true);
    const saved = builder ? await update("builders", builder.id, row) : await add("builders", { id: from?.id ?? idOf(row.name, [...data.builders.map((b) => b.id), ...PROVIDERS.map((p) => p.id)]), checks: {}, ...row });
    setBusy(false);
    if (!saved) return;
    toast(builder ? "Saved." : `${row.name} added. Now record your checks.`);
    onClose();
  };
  return (
    <Modal title={builder ? `Change ${builder.name}` : "Add a builder"} note="Only write what the builder can prove. Everything here except the switch below is on their public page." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {!builder && free.length > 0 && <SelectField id="known" label="Already in our directory?" value={known} onChange={setKnown}><option value="">No, a new one</option>{free.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</SelectField>}
        <div key={known} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="name" name="name" label="Company name" required pattern=".*\S.*" maxLength={80} defaultValue={builder?.name ?? from?.name} readOnly={!!from} />
            <Field id="town" name="town" label="Town" required pattern=".*\S.*" maxLength={60} defaultValue={builder?.town ?? from?.location} />
          </div>
          <Field id="phone" name="phone" label="Phone (optional)" type="tel" maxLength={40} defaultValue={builder?.phone ?? from?.phone} />
          <div className="space-y-1.5"><Label htmlFor="about">About them</Label><Textarea id="about" name="about" className="min-h-20 bg-card text-base" maxLength={500} defaultValue={builder?.about ?? from?.why} /></div>
          <div className="space-y-1.5"><Label htmlFor="works">Finished buildings people can visit, one on each line</Label><Textarea id="works" name="works" className="min-h-24 bg-card text-base" maxLength={1500} defaultValue={builder?.works.join("\n")} /></div>
        </div>
        <label className="flex cursor-pointer min-h-12 items-center gap-3"><input type="checkbox" checked={listed} onChange={(e) => setListed(e.target.checked)} className="h-6 w-6 shrink-0 accent-black" /><span>Show this builder to everyone</span></label>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Save</Button></div>
      </form>
    </Modal>
  );
};

const ChecksDialog = ({ builder, onClose }: { builder: Builder; onClose: () => void }) => {
  const { update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const checks: BuilderChecks = {};
    for (const { id } of BUILDER_CHECKS) if (text(f, `${id}-on`)) checks[id] = { on: text(f, `${id}-on`), ref: text(f, `${id}-ref`) };
    setBusy(true);
    const saved = await update("builders", builder.id, { checks });
    setBusy(false);
    if (!saved) return;
    toast("Checks saved.");
    onClose();
  };
  return (
    <Modal title={`Checks on ${builder.name}`} note="Give the day only for a check you have really done. The days are public. The notes on where the proof is stay with you." onClose={onClose}>
      <form onSubmit={submit} className="space-y-6">
        {BUILDER_CHECKS.map((c) => (
          <fieldset key={c.id}>
            <legend className="font-semibold">{c.label}</legend>
            <p className="text-sm text-muted-foreground">{c.how}</p>
            <div className="mt-2 grid grid-cols-2 gap-4">
              <Field id={`${c.id}-on`} name={`${c.id}-on`} label="Day done" type="date" max={today()} defaultValue={builder.checks[c.id]?.on} aria-label={`${c.label}, day done`} />
              <Field id={`${c.id}-ref`} name={`${c.id}-ref`} label="Where the proof is" maxLength={120} defaultValue={builder.checks[c.id]?.ref} aria-label={`${c.label}, where the proof is`} />
            </div>
          </fieldset>
        ))}
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>Save checks</Button></div>
      </form>
    </Modal>
  );
};

const Builders = () => {
  const { data } = usePortfolio();
  const [open, setOpen] = useState<{ what: "details" | "checks"; builder?: Builder } | null>(null);
  const jobs = (id: string) => data.accounts.filter((a) => a.builder === id).length;
  return (
    <>
      <PageHead title="Builders" action={<Button size="lg" onClick={() => setOpen({ what: "details" })}><Plus /> Add a builder</Button>}>
        Record the checks you have done. Visitors see them with their dates, and see just as clearly what hasn't been checked.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <LiveStatus />
        <Section title="Builders you work with">
          <Rows>
            {data.builders.map((b) => (
              <Row key={b.id} className="md:grid-cols-[minmax(0,1fr)_auto]">
                <div>
                  <h3 className="font-display text-2xl leading-tight">{b.name}</h3>
                  <p className="mt-1 flex flex-wrap items-center gap-2"><CheckedTag checks={b.checks} /><span className="text-muted-foreground">{b.town}. {jobs(b.id) ? `Building for ${jobs(b.id)} of your clients.` : "Not building for a client now."}{!b.listed && " Hidden from visitors."}</span></p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {b.listed && <Button asChild variant="outline" className="h-11"><Link to={`/directory/${b.id}`} aria-label={`Public page of ${b.name}`}>Public page</Link></Button>}
                  <Button variant="outline" className="h-11" aria-label={`Change ${b.name}`} onClick={() => setOpen({ what: "details", builder: b })}>Change</Button>
                  <Button variant="secondary" className="h-11" aria-label={`Record checks on ${b.name}`} onClick={() => setOpen({ what: "checks", builder: b })}>Record checks</Button>
                </div>
              </Row>
            ))}
            {!data.builders.length && <Row>No builders yet. Add the ones who build for your clients.</Row>}
          </Rows>
        </Section>
      </div>
      {open?.what === "details" && <BuilderDialog builder={open.builder} onClose={() => setOpen(null)} />}
      {open?.what === "checks" && <ChecksDialog builder={open.builder!} onClose={() => setOpen(null)} />}
    </>
  );
};

export default Builders;
