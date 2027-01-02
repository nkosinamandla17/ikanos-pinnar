import { useState, type FormEvent } from "react";
import { Plus, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import TicketDialog, { PRIORITY_TONE, PRIORITY_WORD, PinnedPhoto } from "@/components/TicketDialog";
import Code from "@/components/Code";
import { Field, Modal, PageHead, Row, Rows, Section, Tag } from "@/components/kit";
import { useArrival } from "@/hooks/use-arrival";
import { usePortfolio } from "@/hooks/use-portfolio";
import { addDays, showDate, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { FOR_REPAIR, TRADES } from "@/lib/trades";
import { checkSensor, newId, type Sensor, type Ticket } from "@/lib/property";

const ORDER = { urgent: 0, high: 1, normal: 2 };

const Trace = ({ sensor, alert }: { sensor: Sensor; alert: boolean }) => {
  const v = sensor.readings;
  const [lo, hi] = [Math.min(...v), Math.max(...v)];
  // Small wobbles shouldn't fill the whole height
  const span = Math.max(hi - lo, Math.abs(hi) * 0.25, 0.001);
  const at = (n: number, i: number) => [(i / (v.length - 1)) * 116 + 4, 34 - ((n - lo) / span) * 28];
  const [x, y] = at(v[v.length - 1], v.length - 1);
  return (
    <svg viewBox="0 0 126 40" className="h-12 w-36" role="img" aria-label={`Last ${v.length} days: from ${v[0]} to ${v[v.length - 1]} ${sensor.suffix}`}>
      <polyline points={v.map((n, i) => at(n, i).join(",")).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx={x} cy={y} r="4" fill={alert ? "#c0281b" : "currentColor"} />
    </svg>
  );
};

const Maintenance = () => {
  const { data, trades, add, update } = usePortfolio();
  const [adding, setAdding] = useState(false);
  useArrival((sent) => { if (sent.add) setAdding(true); });
  const [editing, setEditing] = useState<{ ticket: Ticket; step: "book" | "finish" | "photo" } | null>(null);
  const code = (id: string) => <Code>{data.units.find((u) => u.id === id)?.code}</Code>;
  const unitName = (id: string) => data.units.find((u) => u.id === id)?.name ?? "Removed home";
  const open = data.tickets.filter((t) => t.status !== "done").sort((a, b) => ORDER[a.priority] - ORDER[b.priority] || (a.created < b.created ? -1 : 1));
  const done = data.tickets.filter((t) => t.status === "done").sort((a, b) => ((a.closed ?? "") < (b.closed ?? "") ? 1 : -1));
  const vendors = [...new Set(data.tickets.map((t) => t.vendor))].filter(Boolean);
  const checked = data.sensors.map((sensor) => ({ sensor, ...checkSensor(sensor) })).sort((a, b) => Number(b.alert) - Number(a.alert));

  const able = editing ? trades.filter((t) => FOR_REPAIR[editing.ticket.category]?.includes(t.trade)).slice(0, 3) : [];

  const inspect = async (s: Sensor, usual: number, latest: number) => {
    const saved = await add("tickets", {
      id: newId("t"), unitId: s.unitId, title: `Inspect ${s.device.toLowerCase()}: ${s.metric.toLowerCase()} is ${latest.toFixed(1)} ${s.suffix}, usually ${usual.toFixed(1)}`,
      category: s.category, priority: "high", status: "new", source: "sensor", created: today(), vendor: "", visit: null, closed: null, cost: 0, photo: null,
    });
    if (saved) toast("Inspection added to your repairs.");
  };
  const book = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const vendor = String(f.get("vendor")).trim();
    if (!vendor) return;
    if (!await update("tickets", editing!.ticket.id, { status: "scheduled", vendor, visit: String(f.get("visit")) })) return;
    toast(`${vendor} noted for this repair. Contact them to confirm.`);
    setEditing(null);
  };
  const finish = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!await update("tickets", editing!.ticket.id, { status: "done", closed: today(), cost: Number(new FormData(e.currentTarget).get("cost")) })) return;
    toast("Repair finished. Its cost is in this month's costs.");
    setEditing(null);
  };

  return (
    <>
      <PageHead title={open.length ? `${open.length} ${open.length === 1 ? "repair" : "repairs"} to do` : "No repairs to do"} action={<Button size="lg" onClick={() => setAdding(true)}><Plus /> Add repair</Button>}>
        The most urgent ones are at the top. Book someone, then press Finish when the work is done.
      </PageHead>
      <div className="wrap space-y-14 pb-14">
        <Section title="To do">
          <Rows>
            {open.map((t) => (
              <Row key={t.id} className="md:grid-cols-[6rem_minmax(0,1fr)_auto]">
                <span><Tag tone={PRIORITY_TONE[t.priority]}>{PRIORITY_WORD[t.priority]}</Tag></span>
                <div>
                  <h3 className="text-lg font-semibold">{t.title}</h3>
                  <p className="text-muted-foreground">
                    {unitName(t.unitId)} {code(t.unitId)}, {t.category}. {t.status === "scheduled" && t.visit ? `${t.vendor} visits ${showDate(t.visit)}.` : `Reported ${showDate(t.created)}${t.source === "tenant" ? " by the tenant" : t.source === "sensor" ? " from a sensor" : ""}.`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {t.photo && <Button variant="outline" className="h-11" onClick={() => setEditing({ ticket: t, step: "photo" })}>Photo</Button>}
                  <Button variant="outline" className="h-11" onClick={() => setEditing({ ticket: t, step: "book" })}>{t.status === "scheduled" ? "Rebook" : "Book a visit"}</Button>
                  <Button variant="secondary" className="h-11" onClick={() => setEditing({ ticket: t, step: "finish" })}>Finish</Button>
                </div>
              </Row>
            ))}
            {!open.length && <Row>Everything is fixed.</Row>}
          </Rows>
        </Section>
        {checked.length > 0 && <Section title="Meters and sensors" note="Compares the last three days with the days before. These readings are simulated until real devices are connected.">
          <Rows>
            {checked.map(({ sensor: s, usual, latest, alert }) => {
              const listed = open.some((t) => t.source === "sensor" && t.unitId === s.unitId && t.category === s.category);
              return (
                <Row key={s.id} className="md:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1fr)_10rem]">
                  <div><h3 className="text-lg font-semibold">{s.device}, {unitName(s.unitId)} {code(s.unitId)}</h3><p className="text-muted-foreground">{s.metric}</p></div>
                  <Trace sensor={s} alert={alert} />
                  <p>{alert && <TriangleAlert className="mr-1.5 inline h-4 w-4 -translate-y-px text-destructive" aria-hidden />}{alert ? <><strong>{latest.toFixed(1)} {s.suffix}</strong>, usually {usual.toFixed(1)}. Check it before it fails.</> : `Normal, about ${usual.toFixed(1)} ${s.suffix}.`}</p>
                  {alert && <Button variant="outline" className="h-11" disabled={listed} onClick={() => inspect(s, usual, latest)}>{listed ? "Inspection listed" : "Add inspection"}</Button>}
                </Row>
              );
            })}
          </Rows>
        </Section>}
        <Section title="Finished">
          <Rows>
            {done.map((t) => (
              <Row key={t.id} className="grid-cols-[minmax(0,1fr)_auto]"><div><p>{t.title}</p><p className="text-muted-foreground">{unitName(t.unitId)} {code(t.unitId)}, {t.vendor || "no contractor"}, {t.closed && showDate(t.closed)}</p></div><p className="font-semibold tabular-nums">{money(t.cost)}</p></Row>
            ))}
            {!done.length && <Row>Finished repairs appear here.</Row>}
          </Rows>
        </Section>
      </div>
      {adding && <TicketDialog source="manager" onClose={() => setAdding(false)} />}
      {editing?.step === "photo" && editing.ticket.photo && <Modal title="Photo from the report" note={editing.ticket.title} onClose={() => setEditing(null)}><PinnedPhoto photo={editing.ticket.photo} /></Modal>}
      {editing?.step === "book" && (
        <Modal title="Book a visit" note={editing.ticket.title} onClose={() => setEditing(null)}>
          <form onSubmit={book} className="space-y-4">
            <Field id="vendor" name="vendor" label="Contractor" list="vendors" required pattern=".*\S.*" maxLength={80} defaultValue={editing.ticket.vendor} />
            <datalist id="vendors">{vendors.map((v) => <option key={v} value={v} />)}</datalist>
            {able.length > 0 && <div className="rounded-xl bg-muted px-4 py-3"><p>Don't have anyone? These service providers do this work:</p><ul>{able.map((t) => <li key={t.id}><Link to={`/service-providers/${t.id}`} className="inline-flex min-h-12 items-center font-semibold underline underline-offset-4 lg:min-h-9">{t.name}, {TRADES[t.trade].label.toLowerCase()} in {t.town}</Link></li>)}</ul></div>}
            <Field id="visit" name="visit" label="Date" type="date" required min={today()} defaultValue={editing.ticket.visit && editing.ticket.visit >= today() ? editing.ticket.visit : addDays(today(), editing.ticket.priority === "urgent" ? 0 : 2)} />
            <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={() => setEditing(null)}>Cancel</Button><Button className="h-11">Save visit</Button></div>
          </form>
        </Modal>
      )}
      {editing?.step === "finish" && (
        <Modal title="Finish this repair" note={editing.ticket.title} onClose={() => setEditing(null)}>
          <form onSubmit={finish} className="space-y-4">
            <Field id="cost" name="cost" label="Final cost ($)" type="number" min={0} step="any" required defaultValue={0} />
            <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={() => setEditing(null)}>Cancel</Button><Button className="h-11">Mark as finished</Button></div>
          </form>
        </Modal>
      )}
    </>
  );
};

export default Maintenance;
