import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Box, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import Choice from "@/components/Choice";
import { Field, Modal, PageHead, Row, Rows, SelectField, Tag } from "@/components/kit";
import { useArrival } from "@/hooks/use-arrival";
import { usePortfolio } from "@/hooks/use-portfolio";
import { addDays, addMonths, daysBetween, showDate, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { ROOM_KINDS, guessRooms } from "@/lib/rooms";
import { showArea, toFeet, toMetres, toSquareFeet } from "@/lib/units";
import { leaseEnd, leaseFor, leaseStart, newId, renewalOutlook, rentOn, suggestedRent, type Lease, type RoomKind, type Unit } from "@/lib/property";

const num = (form: FormData, key: string) => Number(form.get(key));
const str = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

const AddUnit = ({ onClose }: { onClose: () => void }) => {
  const { add } = usePortfolio();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (!str(f, "name")) return;
    const saved = await add("units", {
      id: newId("u"), name: str(f, "name"), address: str(f, "address"), beds: num(f, "beds"), baths: num(f, "baths"), sqft: toSquareFeet(num(f, "area")), rent: num(f, "rent"),
      room: { w: toFeet(num(f, "w")), d: toFeet(num(f, "d")), h: toFeet(num(f, "h")) }, listed: f.has("listed"),
    });
    if (!saved) return;
    toast(`${str(f, "name")} added. Its tour is ready. Use Rooms to enter the other rooms' sizes.`);
    onClose();
  };
  return (
    <Modal title="Add a home" note="These sizes build the 3D tour. You can enter the other rooms' sizes afterwards." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field id="name" name="name" label="Name" required maxLength={60} pattern=".*\S.*" />
        <Field id="address" name="address" label="Address" required maxLength={120} />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field id="beds" name="beds" label="Bedrooms" type="number" min={0} max={20} defaultValue={1} required />
          <Field id="baths" name="baths" label="Bathrooms" type="number" min={0} max={20} step={0.5} defaultValue={1} required />
          <Field id="area" name="area" label="Floor area (m²)" type="number" min={5} max={1850} required />
          <Field id="rent" name="rent" label="Rent (US$)" type="number" min={1} max={100000} required />
        </div>
        <fieldset>
          <legend className="mb-2 font-semibold">Living area, in metres</legend>
          <div className="grid grid-cols-3 gap-4">
            <Field id="w" name="w" label="Width" type="number" min={2.5} max={18} step={0.05} defaultValue={5} required />
            <Field id="d" name="d" label="Depth" type="number" min={2.5} max={18} step={0.05} defaultValue={4.25} required />
            <Field id="h" name="h" label="Ceiling" type="number" min={2.2} max={6} step={0.05} defaultValue={2.75} required />
          </div>
        </fieldset>
        <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" name="listed" defaultChecked className="h-5 w-5 accent-secondary" />Advertise it on the home page while it's empty</label>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11">Add home</Button></div>
      </form>
    </Modal>
  );
};

const metres = (feet: number) => String(Number(toMetres(feet).toFixed(2)));
type Draft = { kind: RoomKind; w: string; d: string };
const RoomsDialog = ({ unit, onClose }: { unit: Unit; onClose: () => void }) => {
  const { update } = usePortfolio();
  const draft = (r: { kind: RoomKind; w: number; d: number }): Draft => ({ kind: r.kind, w: metres(r.w), d: metres(r.d) });
  const [main, setMain] = useState(draft({ ...unit.room, kind: "open" }));
  const [height, setHeight] = useState(metres(unit.room.h));
  const [rooms, setRooms] = useState((unit.room.more ?? guessRooms(unit)).map(draft));
  const change = (n: number, part: Partial<Draft>) => setRooms((list) => list.map((r, i) => (i === n ? { ...r, ...part } : r)));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const size = ({ w, d }: Draft) => ({ w: toFeet(Number(w)), d: toFeet(Number(d)) });
    if (!await update("units", unit.id, { room: { ...size(main), h: toFeet(Number(height)), more: rooms.map((r) => ({ kind: r.kind, ...size(r) })) } })) return;
    toast(`Rooms of ${unit.name} saved. Each one can be toured.`);
    onClose();
  };
  const side = (id: string, label: string, value: string, set: (v: string) => void, min: number) => <Field id={id} label={label} type="number" min={min} max={18} step={0.01} required value={value} onChange={(e) => set(e.target.value)} />;
  return (
    <Modal title={`Rooms of ${unit.name}`} note={unit.room.more ? "Sizes in metres. Visitors can tour every room listed here." : "Sizes in metres. The other rooms are estimates until you save their real sizes."} onClose={onClose}>
      <form onSubmit={submit} className="space-y-5">
        <fieldset>
          <legend className="mb-2 font-semibold">Living area</legend>
          <div className="grid grid-cols-3 gap-3">
            {side("main-w", "Width", main.w, (w) => setMain({ ...main, w }), 2.45)}
            {side("main-d", "Depth", main.d, (d) => setMain({ ...main, d }), 2.45)}
            <Field id="main-h" label="Ceiling" type="number" min={2.2} max={6} step={0.01} required value={height} onChange={(e) => setHeight(e.target.value)} />
          </div>
        </fieldset>
        {rooms.map((r, n) => (
          <fieldset key={n} className="border-t border-border pt-4">
            <legend className="sr-only">Room {n + 2}</legend>
            <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
              <SelectField id={`kind-${n}`} label="Room" value={r.kind} onChange={(kind) => change(n, { kind: kind as RoomKind })}>
                {(["bedroom", "bathroom", "kitchen", "living"] as const).map((k) => <option key={k} value={k}>{ROOM_KINDS[k]}</option>)}
              </SelectField>
              {side(`w-${n}`, "Width", r.w, (w) => change(n, { w }), 1.8)}
              {side(`d-${n}`, "Depth", r.d, (d) => change(n, { d }), 1.8)}
              <Button type="button" variant="outline" className="h-11 w-11 px-0" aria-label={`Remove room ${n + 2}`} onClick={() => setRooms(rooms.filter((_, i) => i !== n))}><Trash2 /></Button>
            </div>
          </fieldset>
        ))}
        {rooms.length < MAX_ROOMS && <Button type="button" variant="outline" className="h-11 w-full" onClick={() => setRooms([...rooms, { kind: "bedroom", w: "3.5", d: "3.5" }])}><Plus /> Add a room</Button>}
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11">Save rooms</Button></div>
      </form>
    </Modal>
  );
};

const OfferDialog = ({ lease, onClose }: { lease: Lease; onClose: () => void }) => {
  const { data, update } = usePortfolio();
  const unit = data.units.find((u) => u.id === lease.unitId);
  const [rent, setRent] = useState(String(suggestedRent(data, lease)));
  const [months, setMonths] = useState("12");
  const outlook = renewalOutlook(data, lease);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!await update("leases", lease.id, { offer: { rent: Number(rent), months: Number(months), sent: today(), status: "sent" } })) return;
    toast(`Offer ready for ${lease.tenant} to answer.`);
    onClose();
  };
  return (
    <Modal title={`Renew ${lease.tenant}`} onClose={onClose} note={`Rent is ${money(rentOn(lease, today()))} now and similar homes ask ${money(unit?.rent ?? 0)}. The suggestion moves towards that by 5% at most.`}>
      <form onSubmit={submit} className="space-y-4">
        <p><strong>{outlook.label}.</strong> {outlook.reasons.length ? `Based on: ${outlook.reasons.join(", ")}.` : ""}</p>
        <div className="grid grid-cols-2 gap-4">
          <Field id="offer-rent" label="New rent a month ($)" type="number" min={1} max={100000} required value={rent} onChange={(e) => setRent(e.target.value)} />
          <SelectField id="offer-months" label="Length" value={months} onChange={setMonths}>{["6", "12", "18", "24"].map((m) => <option key={m} value={m}>{m} months</option>)}</SelectField>
        </div>
        <p className="text-muted-foreground">Check local rules on rent increases and notice before sending.</p>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11">Send offer</Button></div>
      </form>
    </Modal>
  );
};

const AddTenant = ({ unit, onClose }: { unit: Unit; onClose: () => void }) => {
  const { add } = usePortfolio();
  const day = today();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const [start, end] = [str(f, "start"), str(f, "end")];
    if (!str(f, "tenant")) return;
    if (end <= start || end < day) return void toast.error("The end date has to be after the start date, and not in the past.");
    if (!await add("leases", { id: newId("l"), unitId: unit.id, tenant: str(f, "tenant"), email: str(f, "email").toLowerCase(), offer: null, terms: [{ start, end, rent: num(f, "rent") }] })) return;
    toast(`${str(f, "tenant")} added to ${unit.name}.`);
    onClose();
  };
  return (
    <Modal title={`Add a tenant to ${unit.name}`} note="For someone who already has a lease. They see their home by creating an account with this email." onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field id="tenant" name="tenant" label="Full name" required maxLength={80} pattern=".*\S.*" />
        <Field id="tenant-email" name="email" label="Email" type="email" required maxLength={120} />
        <Field id="tenant-rent" name="rent" label="Rent a month ($)" type="number" min={1} max={100000} defaultValue={unit.rent} required />
        <div className="grid grid-cols-2 gap-4"><Field id="start" name="start" label="Lease starts" type="date" defaultValue={day} required /><Field id="end" name="end" label="Lease ends" type="date" defaultValue={addDays(addMonths(day, 12), -1)} required /></div>
        <div className="actions"><Button type="button" variant="outline" className="h-11" onClick={onClose}>Cancel</Button><Button className="h-11">Add tenant</Button></div>
      </form>
    </Modal>
  );
};

const MAX_ROOMS = 40;

const Units = () => {
  const { data, update } = usePortfolio();
  const [letting, setLetting] = useState<Unit | null>(null);
  const [filter, setFilter] = useState<"all" | "let" | "empty">("all");
  const [adding, setAdding] = useState(false);
  useArrival((sent) => { if (sent.add) setAdding(true); if (sent.find) setFilter("all"); });
  const [measuring, setMeasuring] = useState<Unit | null>(null);
  const [renewing, setRenewing] = useState<Lease | null>(null);
  const day = today();
  const rows = data.units.map((unit) => ({ unit, lease: leaseFor(data, unit.id) })).filter((r) => filter === "all" || (filter === "let") === !!r.lease);

  return (
    <>
      <PageHead title="Homes and tenants" action={<Button size="lg" onClick={() => setAdding(true)}><Plus /> Add a home</Button>}>
        Every home you look after, who lives there and what they pay. Open the 3D tour to show a home to someone.
      </PageHead>
      <div className="wrap pb-14">
        <div className="mb-8 max-w-sm"><Choice legend="Show" name="unit-filter" value={filter} onChange={(v) => setFilter(v)} options={[{ value: "all", label: "All" }, { value: "let", label: "With a tenant" }, { value: "empty", label: "Empty" }]} /></div>
        <Rows>
          {rows.map(({ unit, lease }) => {
            const left = lease && daysBetween(day, leaseEnd(lease));
            const outlook = lease && renewalOutlook(data, lease);
            return (
              <Row key={unit.id} className="md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto]">
                <div>
                  <h2 className="font-display text-2xl leading-tight">{unit.name}</h2>
                  <p className="text-muted-foreground">{unit.address}. {unit.beds} bed, {unit.baths} bath, {showArea(unit.sqft)}</p>
                </div>
                {lease ? (
                  <div>
                    <p><strong>{lease.tenant}</strong>, {money(rentOn(lease, day))} a month {leaseStart(lease) > day ? `from ${showDate(leaseStart(lease))}` : `until ${showDate(leaseEnd(lease))}`}</p>
                    <p className="mt-1 flex flex-wrap gap-2">
                      {left <= 90 && <Tag tone="warn">Lease ends in {left} days</Tag>}
                      <Tag tone={outlook.score >= 65 ? "good" : outlook.score >= 45 ? "warn" : "bad"}>{outlook.label}</Tag>
                      {lease.offer && <Tag tone={lease.offer.status === "declined" ? "bad" : "neutral"}>Offer {lease.offer.status}, {money(lease.offer.rent)}</Tag>}
                    </p>
                  </div>
                ) : (
                  <div>
                    <p><Tag tone="warn">Empty</Tag> <span className="ml-1">Asking {money(unit.rent)} a month</span></p>
                    <label className="mt-1 inline-flex min-h-12 lg:min-h-9 cursor-pointer items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-secondary" checked={!!unit.listed} onChange={(e) => update("units", unit.id, { listed: e.target.checked })} />Advertised on the home page</label>
                  </div>
                )}
                <div className="flex flex-wrap gap-2 md:w-[23rem] md:justify-end">
                  {!lease && <Button variant="outline" className="h-11" onClick={() => setLetting(unit)}>Add tenant</Button>}
                  {lease && <Button variant="outline" className="h-11" onClick={() => setRenewing(lease)}>{lease.offer ? "New offer" : "Renew lease"}</Button>}
                  <Button variant="outline" className="h-11" aria-label={`Rooms of ${unit.name}`} onClick={() => setMeasuring(unit)}>Rooms</Button>
                  <Button asChild variant="secondary" className="h-11"><Link to={`/tour/${unit.id}`} aria-label={`3D tour of ${unit.name}`}><Box /> 3D tour</Link></Button>
                </div>
              </Row>
            );
          })}
          {!rows.length && <Row>{data.units.length ? "No homes here." : "No homes yet. Add your first one to start."}</Row>}
        </Rows>
      </div>
      {adding && <AddUnit onClose={() => setAdding(false)} />}
      {measuring && <RoomsDialog unit={measuring} onClose={() => setMeasuring(null)} />}
      {letting && <AddTenant unit={letting} onClose={() => setLetting(null)} />}
      {renewing && <OfferDialog lease={renewing} onClose={() => setRenewing(null)} />}
    </>
  );
};

export default Units;
