import { useState, type FormEvent } from "react";
import { Check, Plus, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import PhotoPicker from "@/components/PhotoPicker";
import Picture from "@/components/Picture";
import { Area, Buttons, useKeep } from "@/components/WorkDialogs";
import { Field, Modal, SelectField, Tag } from "@/components/kit";
import { PHOTO_TIPS } from "@/data/trade-papers";
import { today } from "@/lib/dates";
import { newId } from "@/lib/property";
import { JOB_PHOTOS, MOST_JOBS, TRADES, TRADE_KINDS, WHO, aTrade, firstWords, stepsOf, type StepId, type Trade, type TradeJob, type TradeKind, type Who } from "@/lib/trades";

type Save = (change: Partial<Trade>) => Promise<boolean>;
interface DialogProps { t: Trade; save: Save; /** We are filling it in for them */ staff: boolean; onClose: () => void }

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const lines = (f: FormData, k: string, most: number, longest: number) => text(f, k).split("\n").map((x) => x.trim().slice(0, longest)).filter(Boolean).slice(0, most);
const thisYear = () => Number(today().slice(0, 4));

/** Saves one step and closes it, or stays open when that didn't work */
const useStep = (save: Save, onClose: () => void) => {
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<Partial<Trade> | null>) => {
    setBusy(true);
    const change = await work();
    const saved = !!change && await save(change);
    setBusy(false);
    if (!saved) return;
    toast("Saved.");
    onClose();
  };
  return { busy, run };
};

/** Also used to start a portfolio */
export const YouFields = ({ t, kind, staff }: { t?: Trade; /** Already chosen */ kind?: TradeKind; staff: boolean }) => {
  const [trade, setTrade] = useState<TradeKind>(t?.trade ?? kind ?? "electrician");
  return (
    <>
      <Field id="name" name="name" label={staff ? "Name of the person or business" : "Your name, or your business's name"} autoComplete="name" required pattern=".*\S.*" maxLength={80} defaultValue={t?.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        {!kind && <SelectField id="trade" label="Trade" value={trade} onChange={(v) => setTrade(v as TradeKind)}>{TRADE_KINDS.map((k) => <option key={k} value={k}>{TRADES[k].label}</option>)}</SelectField>}
        <input type="hidden" name="trade" value={trade} />
        <Field id="since" name="since" label="Year you started (optional)" type="number" inputMode="numeric" min={1950} max={thisYear()} step={1} defaultValue={t?.since ?? undefined} />
        <Field id="town" name="town" label="Town" required pattern=".*\S.*" maxLength={60} defaultValue={t?.town} />
        <Field id="travel" name="travel" label="Other places you go to (optional)" placeholder="Norton, Ruwa" maxLength={120} defaultValue={t?.travel} />
      </div>
      <Field id="phone" name="phone" label="Phone or WhatsApp number" type="tel" autoComplete="tel" required minLength={5} maxLength={40} defaultValue={t?.phone} />
      <p className="text-sm text-muted-foreground">The number isn't shown on the website. A customer gets it when we pass their request on.</p>
    </>
  );
};
export const youOf = (f: FormData) => ({ name: text(f, "name"), trade: text(f, "trade") as TradeKind, town: text(f, "town"), travel: text(f, "travel"), since: Number(f.get("since")) || null, phone: text(f, "phone") });

const YouDialog = ({ t, save, staff, onClose }: DialogProps) => {
  const { busy, run } = useStep(save, onClose);
  return (
    <Modal title="Who you are" onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(async () => ({ ...youOf(f), ...(staff ? { email: text(f, "email").toLowerCase() } : {}) })); }}>
        <YouFields t={t} staff={staff} />
        {staff && <Field id="email" name="email" label="Their email address (optional). Whoever signs in with it can change this portfolio." type="email" maxLength={120} defaultValue={t.email} />}
        <Buttons busy={busy} save="Save" onClose={onClose} />
      </form>
    </Modal>
  );
};

const SkillsDialog = ({ t, save, onClose }: DialogProps) => {
  const { busy, run } = useStep(save, onClose);
  const usual = TRADES[t.trade].skills;
  const [own, setOwn] = useState(t.skills.filter((s) => !usual.includes(s)));
  const [typed, setTyped] = useState("");
  const addOwn = () => { const s = typed.trim(); if (s && !own.includes(s) && !usual.includes(s)) setOwn([...own, s]); setTyped(""); };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const ticked = new FormData(e.currentTarget).getAll("skill").map(String);
    const last = typed.trim();
    void run(async () => ({ skills: [...new Set([...ticked, ...own, ...(last ? [last] : [])])].slice(0, 16) }));
  };
  return (
    <Modal title="The work you do" note="Tick what you can do well. Leave out what you are still learning." onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <fieldset><legend className="sr-only">Usual work for this trade</legend>
          <ul className="grid gap-x-6 sm:grid-cols-2">
            {usual.map((s) => <li key={s}><label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" name="skill" value={s} defaultChecked={t.skills.includes(s)} className="h-6 w-6 shrink-0 accent-black" />{s}</label></li>)}
          </ul>
        </fieldset>
        {own.length > 0 && <ul aria-label="Your own" className="flex flex-wrap gap-2">{own.map((s) => <li key={s} className="flex items-center rounded-full border border-input pl-4">{s}<button type="button" aria-label={`Remove ${s}`} className="grid h-12 w-12 place-items-center lg:h-10 lg:w-10" onClick={() => setOwn(own.filter((x) => x !== s))}><X className="h-4 w-4" aria-hidden /></button></li>)}</ul>}
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Field id="other-skill" label="Something else" maxLength={60} value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addOwn(); } }} /></div>
          <Button type="button" variant="outline" className="h-11" onClick={addOwn}>Add</Button>
        </div>
        <Buttons busy={busy} save="Save" onClose={onClose} />
      </form>
    </Modal>
  );
};

const JobDialog = ({ t, save, job, onClose }: DialogProps & { job?: TradeJob }) => {
  const keep = useKeep();
  const { busy, run } = useStep(save, onClose);
  const [kept, setKept] = useState(job?.photos ?? []);
  const [fresh, setFresh] = useState<string[]>([]);
  const [who, setWho] = useState<Who>(job?.who ?? "customer");
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      const ids = await keep({ trade: t.id }, fresh);
      if (!ids) return null;
      const row: TradeJob = { id: job?.id ?? newId("w"), title: text(f, "title"), place: text(f, "place"), year: Number(f.get("year")), who, about: text(f, "about"), photos: [...kept, ...ids] };
      return { jobs: job ? t.jobs.map((j) => (j.id === job.id ? row : j)) : [row, ...t.jobs] };
    });
  };
  return (
    <Modal title={job ? "Change this job" : "Add a finished job"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {kept.length > 0 && (
          <ul className="grid grid-cols-3 gap-2">
            {kept.map((id, i) => <li key={id} className="relative"><Picture id={id} still alt={`Photo ${i + 1}`} /><button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setKept(kept.filter((x) => x !== id))} className="absolute right-0 top-0 grid h-12 w-12 place-items-center"><span className="grid h-8 w-8 place-items-center rounded-full bg-secondary text-secondary-foreground"><X className="h-4 w-4" aria-hidden /></span></button></li>)}
          </ul>
        )}
        <PhotoPicker photos={fresh} onChange={setFresh} label={kept.length ? "Add another photo" : "Add photos"} most={JOB_PHOTOS - kept.length} />
        <details className="rounded-xl bg-muted px-4"><summary className="flex min-h-12 cursor-pointer items-center font-semibold">Which photos work</summary><p>What customers want to see from {aTrade(t.trade)}:</p><ul className="list-disc space-y-1 pb-3 pl-5">{TRADES[t.trade].photos.map((x) => <li key={x}>{x}</li>)}</ul><p>For every photo:</p><ul className="list-disc space-y-1 pb-4 pl-5">{PHOTO_TIPS.map((x) => <li key={x}>{x}</li>)}</ul></details>
        <Field id="title" name="title" label="What you did" placeholder="Wired a three-bedroom house" required pattern=".*\S.*" maxLength={80} defaultValue={job?.title} />
        <SelectField id="who" label="Who it was for" value={who} onChange={(v) => setWho(v as Who)}>{(Object.keys(WHO) as Who[]).map((k) => <option key={k} value={k}>{WHO[k]}</option>)}</SelectField>
        <div className="grid grid-cols-2 gap-4">
          <Field id="place" name="place" label="Town or area" maxLength={80} defaultValue={job?.place} />
          <Field id="year" name="year" label="Year" type="number" inputMode="numeric" min={1950} max={thisYear()} step={1} required defaultValue={job?.year ?? thisYear()} />
        </div>
        <Area id="about" label="What was difficult, and how you solved it (optional)" maxLength={500} defaultValue={job?.about} />
        <Buttons busy={busy} save="Save job" onClose={onClose} />
      </form>
    </Modal>
  );
};

const AboutDialog = ({ t, save, onClose }: DialogProps) => {
  const { busy, run } = useStep(save, onClose);
  const [about, setAbout] = useState(t.about);
  return (
    <Modal title="In your own words" note="Say what you do, how long you have done it, and what customers can expect from you." onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(async () => ({ about: about.trim() })); }}>
        <div className="space-y-1.5"><label htmlFor="own-words" className="text-sm font-medium">About your work</label><textarea id="own-words" className="min-h-40 w-full rounded-md border border-input bg-card px-3 py-2 text-base" maxLength={800} value={about} onChange={(e) => setAbout(e.target.value)} /></div>
        <Button type="button" variant="outline" className="h-11" onClick={() => setAbout(firstWords(t))}><Wand2 /> Write a first version for me</Button>
        <p className="text-sm text-muted-foreground">It uses only what you filled in. Read it, and change what isn't right.</p>
        <Buttons busy={busy} save="Save" onClose={onClose} />
      </form>
    </Modal>
  );
};

const TrainingDialog = ({ t, save, onClose }: DialogProps) => {
  const { busy, run } = useStep(save, onClose);
  return (
    <Modal title="Training and certificates" note="Write only what you can show us. Visitors see that we haven't checked it until we have seen the certificate." onClose={onClose}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void run(async () => ({ training: lines(f, "training", 8, 160) })); }}>
        <Area id="training" label="One on each line" placeholder={"Trade test Class 2, 2024\nLearned on the job with a licensed electrician"} maxLength={1300} defaultValue={t.training.join("\n")} />
        <Buttons busy={busy} save="Save" onClose={onClose} />
      </form>
    </Modal>
  );
};

const PeopleDialog = ({ t, save, onClose }: DialogProps) => {
  const { busy, run } = useStep(save, onClose);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => ({ people: [0, 1, 2].map((i) => ({ name: text(f, `who-${i}`), phone: text(f, `call-${i}`) })).filter((p) => p.name && p.phone) }));
  };
  return (
    <Modal title="People we can call" note="People you worked for, or who trained you. Ask them first if we may call. Only we see these." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {[0, 1, 2].map((i) => (
          <fieldset key={i} className="grid grid-cols-2 gap-4"><legend className="sr-only">Person {i + 1}</legend>
            <Field id={`who-${i}`} name={`who-${i}`} label={`Name ${i + 1}`} maxLength={80} defaultValue={t.people[i]?.name} />
            <Field id={`call-${i}`} name={`call-${i}`} label={`Phone ${i + 1}`} type="tel" minLength={5} maxLength={40} defaultValue={t.people[i]?.phone} />
          </fieldset>
        ))}
        <Buttons busy={busy} save="Save" onClose={onClose} />
      </form>
    </Modal>
  );
};

const DIALOGS: Record<Exclude<StepId, "jobs">, (p: DialogProps) => JSX.Element> = { you: YouDialog, skills: SkillsDialog, about: AboutDialog, training: TrainingDialog, people: PeopleDialog };

const Filled = ({ t, id, staff }: { t: Trade; id: StepId; staff: boolean }) => {
  const s = (v: string) => <p className="mt-2 max-w-[65ch] whitespace-pre-line">{v}</p>;
  if (id === "you") return s(`${t.name}. ${TRADES[t.trade].label}, ${t.town}${t.travel ? `, also ${t.travel}` : ""}. ${t.phone}${staff && t.email ? `, ${t.email}` : ""}`);
  if (id === "skills") return s(t.skills.join(", "));
  if (id === "about") return s(t.about);
  if (id === "training") return s(t.training.join("\n"));
  return s(t.people.map((p) => `${p.name}, ${p.phone}`).join("\n"));
};

/** The steps to a portfolio, each opening on its own, for its owner or for us when we fill it in for them */
const PortfolioEditor = ({ t, save, staff = false }: { t: Trade; save: Save; staff?: boolean }) => {
  const [open, setOpen] = useState<{ step: StepId; job?: TradeJob } | null>(null);
  const removeJob = async (job: TradeJob) => {
    if (await save({ jobs: t.jobs.filter((j) => j.id !== job.id) })) toast(`${job.title} removed.`, { action: { label: "Undo", onClick: () => save({ jobs: t.jobs }) } });
  };
  const Dialog = open && open.step !== "jobs" ? DIALOGS[open.step] : null;
  return (
    <>
      <ol className="rounded-3xl bg-card px-5 py-1 sm:px-7">
        {stepsOf(t).map((s, i) => (
          <li key={s.id} className="flex gap-4 border-b border-border py-5 last:border-b-0 sm:gap-5">
            <span aria-hidden className={`grid h-9 w-9 shrink-0 place-items-center rounded-full font-semibold ${s.done ? "bg-[#dcefdf] text-[#14532d]" : "bg-muted"}`}>{s.done ? <Check className="h-5 w-5" /> : i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
                <div className="min-w-0 flex-1 basis-64">
                  <h3 className="flex flex-wrap items-center gap-2 font-display text-2xl leading-tight">{s.title} {!s.done && <Tag tone={s.need ? "warn" : "neutral"}>{s.need ? "Needed" : "Helps you"}</Tag>}<span className="sr-only">{s.done ? ", done" : ""}</span></h3>
                  {(!s.done || s.id === "jobs") && <p className="mt-1 max-w-[60ch] text-muted-foreground">{s.done ? `${t.jobs.length} of ${MOST_JOBS} places used. Visitors see the first one at the top.` : s.why}</p>}
                  {s.id !== "jobs" && s.done && <Filled t={t} id={s.id} staff={staff} />}
                </div>
                {s.id === "jobs" ? t.jobs.length < MOST_JOBS && <Button variant={s.done ? "outline" : "default"} className="h-11" onClick={() => setOpen({ step: "jobs" })}><Plus /> Add a finished job</Button>
                  : <Button variant={s.done || !s.need ? "outline" : "default"} className="h-11" aria-label={`${s.done ? "Change" : "Fill in"}: ${s.title}`} onClick={() => setOpen({ step: s.id })}>{s.done ? "Change" : "Fill in"}</Button>}
              </div>
              {s.id === "jobs" && t.jobs.length > 0 && (
                <ul className="mt-4 space-y-3">
                  {t.jobs.map((j) => (
                    <li key={j.id} className="grid grid-cols-[6rem_minmax(0,1fr)] items-start gap-4 rounded-2xl bg-background p-3 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-center">
                      {j.photos[0] ? <Picture id={j.photos[0]} still alt="" /> : <p className="grid aspect-[4/3] place-items-center rounded-xl bg-muted px-1 text-center text-sm">No photo yet</p>}
                      <div><p className="font-semibold">{j.title}</p><p className="text-sm text-muted-foreground">{[j.place, j.year, WHO[j.who].toLowerCase()].filter(Boolean).join(", ")}</p></div>
                      <div className="flex gap-2 max-sm:col-span-2"><Button variant="outline" className="h-11" aria-label={`Change ${j.title}`} onClick={() => setOpen({ step: "jobs", job: j })}>Change</Button><Button variant="outline" className="h-11" aria-label={`Remove ${j.title}`} onClick={() => removeJob(j)}>Remove</Button></div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ol>
      {open?.step === "jobs" && <JobDialog t={t} save={save} staff={staff} job={open.job} onClose={() => setOpen(null)} />}
      {Dialog && <Dialog t={t} save={save} staff={staff} onClose={() => setOpen(null)} />}
    </>
  );
};

export default PortfolioEditor;
