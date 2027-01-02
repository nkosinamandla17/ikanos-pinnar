import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { MapPin, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import Choice from "@/components/Choice";
import PhotoPicker from "@/components/PhotoPicker";
import { Field, Modal } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { addDays, today } from "@/lib/dates";
import { newId } from "@/lib/property";
import type { ClientAccount } from "@/lib/sales";
import { PARTS, stagesOf, type Inspection, type Match, type Milestone, type Part, type Result, type Spot } from "@/lib/works";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export const Area = ({ id, label, ...rest }: { id: string; label: string; required?: boolean; maxLength?: number; defaultValue?: string; placeholder?: string }) => (
  <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label><Textarea id={id} name={id} className="min-h-24 bg-card text-base" {...rest} /></div>
);
export const Buttons = ({ busy, save, onClose }: { busy: boolean; save: string; onClose: () => void }) => (
  <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11" disabled={busy}>{save}</Button></div>
);

/** Photos go first, so that a note never points at one that isn't there. Null when one couldn't be kept. */
export const useKeep = () => {
  const { addPicture } = usePortfolio();
  return async (of: Parameters<typeof addPicture>[0], photos: string[]) => {
    const ids: string[] = [];
    for (const src of photos) {
      const id = await addPicture(of, src);
      if (!id) return null;
      ids.push(id);
    }
    return ids;
  };
};

export const StageDialog = ({ account, stage, onClose }: { account: ClientAccount; stage?: Milestone; onClose: () => void }) => {
  const { data, add, update } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const terms = { name: text(f, "stage-name"), deliverable: text(f, "deliverable"), evidence: text(f, "evidence"), due: text(f, "due"), budget: Number(f.get("budget")) };
    setBusy(true);
    const last = stagesOf(data, account.id).at(-1)?.step ?? 0;
    const saved = stage ? await update("milestones", stage.id, terms) : await add("milestones", { id: newId("s"), accountId: account.id, step: last + 1, ...terms, agreed: null, ready: null });
    setBusy(false);
    if (!saved) return;
    toast(`Saved. ${account.client} has to agree to it.`);
    onClose();
  };
  return (
    <Modal title={stage ? "Change this stage" : "Add a stage"} note={stage?.agreed ? `${account.client} agreed to this stage. If you change it, they have to agree again.` : `Work and payment start when ${account.client} agrees.`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field id="stage-name" name="stage-name" label="Name" required pattern=".*\S.*" maxLength={80} defaultValue={stage?.name} />
        <Area id="deliverable" label="What will be finished" required maxLength={500} defaultValue={stage?.deliverable} />
        <Area id="evidence" label="What must be shown before it is paid" required maxLength={500} defaultValue={stage?.evidence} />
        <div className="grid grid-cols-2 gap-4">
          <Field id="budget" name="budget" label="Budget (US$)" type="number" min={1} max={10000000} step={0.01} required defaultValue={stage?.budget} />
          <Field id="due" name="due" label="Finished by" type="date" required defaultValue={stage?.due ?? addDays(today(), 30)} />
        </div>
        <Buttons busy={busy} save="Save stage" onClose={onClose} />
      </form>
    </Modal>
  );
};

export const BookDialog = ({ account, stage, second, before, onClose }: { account: ClientAccount; stage: Milestone; second: boolean; /** Who inspected it last time */ before?: string; onClose: () => void }) => {
  const { data, add } = usePortfolio();
  const [busy, setBusy] = useState(false);
  const builder = data.builders.find((b) => b.id === account.builder)?.name;
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const inspector = text(f, "inspector");
    const same = (name?: string) => !!name && name.toLowerCase() === inspector.toLowerCase();
    if (same(builder)) return void toast.error("The builder can't inspect their own work.");
    if (second && same(before)) return void toast.error("A second inspection needs a different inspector.");
    setBusy(true);
    const saved = await add("inspections", { id: newId("i"), milestoneId: stage.id, inspector, papers: text(f, "papers"), day: text(f, "day"), second, result: null, recorded: null, compared: {}, measured: "", notes: "", photos: [] });
    setBusy(false);
    if (!saved) return;
    toast(`Inspection booked. ${account.client} can see who is coming, and when.`);
    onClose();
  };
  return (
    <Modal title={second ? "Book a second inspection" : "Book an inspection"} note={second ? `${account.client} objected, so it has to be someone other than ${before}.` : `Of ${stage.name.toLowerCase()}. ${account.client} sees the name and the day.`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field id="inspector" name="inspector" label="Inspector's full name" required pattern=".*\S.*" maxLength={80} />
        <Field id="papers" name="papers" label="Profession and registration number" placeholder="Civil engineer, registration number" required pattern=".*\S.*" maxLength={120} />
        <Field id="day" name="day" label="Day" type="date" required min={today()} defaultValue={addDays(today(), 2)} />
        <p className="text-muted-foreground">Only a person registered with the Engineering Council of Zimbabwe may call themselves an engineer. Ask for the number and check it.</p>
        <label className="flex cursor-pointer min-h-12 items-start gap-3 py-2"><input type="checkbox" required className="mt-0.5 h-6 w-6 shrink-0 accent-black" /><span>We chose this person and we pay them. They don't work for the builder.</span></label>
        <Buttons busy={busy} save="Book it" onClose={onClose} />
      </form>
    </Modal>
  );
};

export const ResultDialog = ({ account, stage, inspection, onClose }: { account: ClientAccount; stage: Milestone; inspection: Inspection; onClose: () => void }) => {
  const { update } = usePortfolio();
  const keep = useKeep();
  const [busy, setBusy] = useState(false);
  const [compared, setCompared] = useState<Record<Part, Match>>({ walls: "skipped", openings: "skipped", levels: "skipped" });
  const [result, setResult] = useState<Result | "">("");
  const [photos, setPhotos] = useState<string[]>([]);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!result) return void toast.error("Choose the result.");
    if (!photos.length) return void toast.error("Add at least one photo.");
    setBusy(true);
    const ids = await keep({ account: account.id }, photos);
    const saved = !!ids && await update("inspections", inspection.id, { result, day: text(f, "done-on"), compared, measured: text(f, "measured"), notes: text(f, "notes"), photos: ids });
    setBusy(false);
    if (!saved) return;
    toast(result === "fail" ? "Saved. The stage goes back to the builder." : `Saved. ${account.client} can see it, and has 7 days to object.`);
    onClose();
  };
  return (
    <Modal title="Record the inspection" note={`${stage.name}, by ${inspection.inspector}. It can't be changed after you save it.`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <div className="rounded-xl bg-muted px-4 py-3">
          <p><strong>To show:</strong> {stage.evidence}</p>
          {account.house && <Button asChild variant="outline" className="mt-3 h-11"><Link to={`/stand#${account.house}`} target="_blank"><Smartphone /> Open the plan on the stand</Link></Button>}
        </div>
        {(Object.keys(PARTS) as Part[]).map((p) => <Choice key={p} legend={`${PARTS[p]}, compared with the plan`} name={`part-${p}`} value={compared[p]} onChange={(v) => setCompared({ ...compared, [p]: v })} options={[{ value: "yes", label: "Right" }, { value: "no", label: "Wrong" }, { value: "skipped", label: "Not checked" }]} />)}
        <Area id="measured" label="What was measured" placeholder="Front wall 13.52 m, plan 13.50 m" required maxLength={1000} />
        <PhotoPicker photos={photos} onChange={setPhotos} label="Add photos" />
        <Choice legend="Result" name="result" value={result} onChange={(v) => setResult(v as Result)} options={[{ value: "pass", label: "Passed" }, { value: "conditional", label: "Passed, with things to put right" }, { value: "fail", label: "Not passed" }]} />
        <Area key={result === "pass" ? "notes" : "fix"} id="notes" label={result && result !== "pass" ? "What has to be put right" : "Notes (optional)"} required={!!result && result !== "pass"} maxLength={2000} />
        <Field id="done-on" name="done-on" label="Day it was done" type="date" required max={today()} defaultValue={inspection.day < today() ? inspection.day : today()} />
        <Buttons busy={busy} save="Save result" onClose={onClose} />
      </form>
    </Modal>
  );
};

export const DiaryDialog = ({ account, onClose }: { account: ClientAccount; onClose: () => void }) => {
  const { add } = usePortfolio();
  const keep = useKeep();
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState<string[]>([]);
  const [spot, setSpot] = useState<Spot | "asking" | null>(null);
  const locate = () => {
    setSpot("asking");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => setSpot({ lat: Number(c.latitude.toFixed(5)), lng: Number(c.longitude.toFixed(5)), within: Math.max(1, Math.round(c.accuracy)) }),
      () => { setSpot(null); toast.error("Your phone didn't give its location. Allow it in the browser's settings, or save without it."); },
      { enableHighAccuracy: true, timeout: 20000 },
    );
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const ids = await keep({ account: account.id }, photos);
    const saved = !!ids && await add("updates", { id: newId("d"), accountId: account.id, at: new Date().toISOString(), note: text(f, "note"), workers: Number(f.get("workers")), materials: text(f, "materials"), video: text(f, "video"), photos: ids, spot: spot === "asking" ? null : spot });
    setBusy(false);
    if (!saved) return;
    toast(`Saved. ${account.client} can see it.`);
    onClose();
  };
  return (
    <Modal title="Write in the site diary" note="The time is added when you save. A line can't be changed or removed afterwards." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <PhotoPicker photos={photos} onChange={setPhotos} label="Take a photo" live />
        <Area id="note" label="What was done today" required maxLength={1000} />
        <Field id="workers" name="workers" label="People at work" type="number" inputMode="numeric" min={0} max={500} step={1} required />
        <Field id="materials" name="materials" label="Materials used (optional)" placeholder="900 bricks, 11 bags of cement" maxLength={500} />
        <Field id="video" name="video" label="Link to a short video (optional)" type="url" pattern="https://.*" title="A link that starts with https://" placeholder="https://" maxLength={500} />
        <div className="flex flex-wrap items-center gap-3" aria-live="polite">
          <Button type="button" variant="outline" className="h-11" disabled={spot === "asking"} onClick={locate}><MapPin /> {spot === "asking" ? "Looking…" : spot ? "Look again" : "Add where I am"}</Button>
          {spot && spot !== "asking" && <p>Found, within {spot.within} m.</p>}
        </div>
        <Buttons busy={busy} save="Save" onClose={onClose} />
      </form>
    </Modal>
  );
};
