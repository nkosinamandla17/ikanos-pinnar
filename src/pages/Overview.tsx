import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import MoneyChart from "@/components/MoneyChart";
import { PageHead, Row, Rows, Section, Tag, type Tone } from "@/components/kit";
import { usePortfolio } from "@/hooks/use-portfolio";
import { addDays, monthOf, showDate, today } from "@/lib/dates";
import { money } from "@/lib/plan";
import { byMonth, checkSensor, isOccupied, isOverdue, leaseEnd, leaseFor, recurring, renewalOutlook, unanswered } from "@/lib/property";

const Overview = () => {
  const { data } = usePortfolio();
  const day = today();
  const unitName = (id: string) => data.units.find((u) => u.id === id)?.name ?? "Removed unit";
  const occupied = data.units.filter((u) => isOccupied(data, u.id)).length;
  const empty = data.units.filter((u) => !leaseFor(data, u.id));
  const due = data.payments.filter((p) => monthOf(p.due) === monthOf(day));
  const paid = due.filter((p) => p.paidOn);
  const sum = (list: { amount: number }[]) => list.reduce((s, p) => s + p.amount, 0);
  const overdue = data.payments.filter((p) => isOverdue(p));
  const leases = data.units.flatMap((u) => leaseFor(data, u.id) ?? []);
  const outlooks = leases.map((lease) => ({ lease, ...renewalOutlook(data, lease) })).sort((a, b) => a.score - b.score);
  const patterns = recurring(data);

  const todo: { tone: Tone; tag: string; text: string; to: string }[] = [
    ...data.tickets.filter((t) => t.status === "new").sort((a, b) => Number(b.priority === "urgent") - Number(a.priority === "urgent"))
      .map((t) => ({ tone: (t.priority === "urgent" ? "bad" : t.priority === "high" ? "warn" : "neutral") as Tone, tag: "Repair", text: `${unitName(t.unitId)}: ${t.title}`, to: "/maintenance" })),
    ...data.sensors.filter((s) => checkSensor(s).alert).map((s) => ({ tone: "warn" as Tone, tag: "Sensor", text: `${unitName(s.unitId)}: ${s.device.toLowerCase()} readings are unusual`, to: "/maintenance" })),
    ...overdue.map((p) => { const l = data.leases.find((x) => x.id === p.leaseId); return { tone: "bad" as Tone, tag: "Overdue", text: `${l?.tenant ?? "Tenant"} owes ${money(p.amount)} from ${showDate(p.due)}${p.reportedOn ? ", and says it is paid" : ""}`, to: "/payments" }; }),
    ...unanswered(data).map((l) => ({ tone: "warn" as Tone, tag: "Message", text: `${l.tenant} is waiting for a reply`, to: "/messages" })),
    ...data.purchases.filter((p) => p.status === "new").map((p) => ({ tone: "warn" as Tone, tag: "Offer", text: `${p.name} offers ${money(p.amount)} for ${data.sales.find((s) => s.id === p.saleId)?.name ?? "a property"}`, to: "/sales" })),
    ...data.accounts.filter((a) => a.status === "requested").map((a) => ({ tone: "neutral" as Tone, tag: "Account", text: `${a.client} asked for an account`, to: "/funds" })),
    ...data.entries.filter((e) => e.status === "reported" || e.status === "approved").map((e) => ({ tone: "warn" as Tone, tag: "Client funds", text: `${data.accounts.find((a) => a.id === e.accountId)?.client ?? "A client"} ${e.status === "reported" ? "sent" : "approved"} ${money(e.amount)}${e.status === "approved" ? ` for ${e.label.toLowerCase()}` : ""}`, to: "/funds" })),
    ...data.applications.filter((a) => a.status === "new").map((a) => ({ tone: "neutral" as Tone, tag: "Application", text: `${a.name} applied for ${unitName(a.unitId)}`, to: "/applications" })),
    ...leases.filter((l) => leaseEnd(l) <= addDays(day, 90) && l.offer?.status !== "sent").map((l) => ({ tone: "neutral" as Tone, tag: "Renewal", text: `${l.tenant}'s lease ends ${showDate(leaseEnd(l))}. No offer sent.`, to: "/units" })),
  ];

  if (!data.units.length && !todo.length) {
    return <PageHead title="Add your first unit" action={<><Button asChild size="lg"><Link to="/units">Go to units</Link></Button><Button asChild size="lg" variant="outline"><Link to="/account">I'm buying or building</Link></Button></>}>Once a unit is in, you can advertise it with a 3D tour, take applications and track its rent and repairs.</PageHead>;
  }

  return (
    <>
      <PageHead title={`${occupied} of ${data.units.length} units occupied`}>
        {money(sum(paid))} of {money(sum(due))} rent is in for this month. {empty.length ? `${empty.map((u) => u.name).join(" and ")} ${empty.length === 1 ? "is" : "are"} empty.` : "Nothing is empty."}
      </PageHead>
      <div className="wrap grid gap-x-16 gap-y-12 pb-14 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Section title="Needs you">
          <Rows>
            {todo.map((t) => (
              <li key={t.tag + t.text} className="border-b border-border last:border-b-0">
                <Link to={t.to} className="group flex items-center gap-3 py-3 hover:underline hover:underline-offset-4">
                  <span className="w-[6.5rem] shrink-0"><Tag tone={t.tone}>{t.tag}</Tag></span>
                  <span className="flex-1">{t.text}</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
                </Link>
              </li>
            ))}
            {!todo.length && <Row>Nothing is waiting for you.</Row>}
          </Rows>
        </Section>
        <Section title="Money in and out"><MoneyChart months={byMonth(data)} /></Section>
        <Section title="Who might leave" note="Points for late rent, open repairs, rent against market and time in the unit. An estimate, not a prediction model.">
          <Rows>
            {outlooks.slice(0, 4).map(({ lease, label, score, reasons }) => (
              <Row key={lease.id} className="sm:grid-cols-[minmax(0,1fr)_auto]">
                <div>
                  <p className="font-semibold">{lease.tenant}, {unitName(lease.unitId)}</p>
                  <p className="text-muted-foreground first-letter:uppercase">{reasons.length ? reasons.join(", ") : "Nothing of note"}</p>
                </div>
                <span><Tag tone={score >= 65 ? "good" : score >= 45 ? "warn" : "bad"}>{label}</Tag></span>
              </Row>
            ))}
            {!outlooks.length && <Row>No current leases.</Row>}
          </Rows>
        </Section>
        <Section title="Repairs that keep coming back" note="The same kind of repair in one unit, twice or more in a year.">
          <Rows>
            {patterns.map((r) => (
              <Row key={r.unitId + r.category}><p><strong>{unitName(r.unitId)}:</strong> {r.count} {r.category} repairs, {money(r.cost)} so far. An inspection may cost less than the next call-out.</p></Row>
            ))}
            {!patterns.length && <Row>No repeat repairs.</Row>}
          </Rows>
        </Section>
      </div>
    </>
  );
};

export default Overview;
